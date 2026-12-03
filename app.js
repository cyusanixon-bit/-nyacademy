import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// NY Academy public browser credentials. Publishable keys are designed for frontend use;
// database access is protected by the Row Level Security policies in Supabase.
const SUPABASE_URL = "https://vknrliwdwrkcrqwwagva.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zwsYddcCXBdz8x14qzzwuQ_bx5xBf56";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (selector) => document.querySelector(selector);
const authView = $("#auth-view");
const appView = $("#app-view");
const authMessage = $("#auth-message");
const statusMessage = $("#status-message");
let currentUser = null;
let currentGroup = null;
let myGroupIds = new Set();
let groupsCache = [];
let chatChannel = null;
let chatMessages = [];

function message(el, text, error = false) {
  el.textContent = text || "";
  el.style.color = error ? "#ff9a9a" : "#64d7e8";
}
function showAuth(tab = "login") {
  authView.classList.remove("hidden");
  appView.classList.add("hidden");
  $("#signout-btn").classList.add("hidden");
  document.querySelectorAll("[data-auth-tab]").forEach(b => b.classList.toggle("active", b.dataset.authTab === tab));
  $("#login-form").classList.toggle("hidden", tab !== "login");
  $("#signup-form").classList.toggle("hidden", tab !== "signup");
}
function showApp() {
  $("#user-label").textContent = currentUser?.user_metadata?.display_name || "Student";
  authView.classList.add("hidden");
  appView.classList.remove("hidden");
  $("#signout-btn").classList.remove("hidden");
}
function setMainView(name) {
  $("#group-detail-view").classList.add("hidden");
  document.querySelectorAll(".content-view").forEach(v => v.classList.add("hidden"));
  $(`#${name}-view`).classList.remove("hidden");
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === name));
}
function safeDate(value) {
  if (!value) return "No due date";
  return new Date(value).toLocaleString([], {dateStyle:"medium", timeStyle:"short"});
}
function escapeText(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function groupCard(group, joined = false) {
  const isMember = myGroupIds.has(group.id);
  return `<article class="group-card">
    <p class="eyebrow">${escapeText(group.subject || "GENERAL")}</p>
    <h3>${escapeText(group.name)}</h3>
    <p>${escapeText(group.description || "A place to learn together.")}</p>
    <div class="group-meta"><span>${group.visibility === "private" ? "Private" : "Public"}</span><span>${isMember ? "Member" : "Open to join"}</span></div>
    <button class="button ${isMember ? "ghost" : "primary"}" data-open-group="${group.id}">${isMember ? "Open group" : "Join group"}</button>
  </article>`;
}
async function loadDashboard() {
  if (!currentUser) return;
  message(statusMessage, "Loading your learning space…");
  const [mine, publicGroups] = await Promise.all([
    supabase.from("group_members").select("group_id").eq("user_id", currentUser.id),
    supabase.from("study_groups").select("*").eq("visibility", "public").order("created_at", {ascending:false}).limit(60)
  ]);
  if (mine.error || publicGroups.error) {
    message(statusMessage, mine.error?.message || publicGroups.error?.message, true); return;
  }
  myGroupIds = new Set((mine.data || []).map(x => x.group_id));
  groupsCache = publicGroups.data || [];
  const mineGroups = groupsCache.filter(g => myGroupIds.has(g.id));
  // Private groups are fetched through memberships only; RLS permits members to see them.
  const privateIds = [...myGroupIds].filter(id => !groupsCache.some(g => g.id === id));
  let privateGroups = [];
  if (privateIds.length) {
    const p = await supabase.from("study_groups").select("*").in("id", privateIds);
    if (!p.error) privateGroups = p.data || [];
  }
  const allMine = [...mineGroups, ...privateGroups];
  groupsCache = [...groupsCache, ...privateGroups.filter(g => !groupsCache.some(x => x.id === g.id))];
  $("#welcome-title").textContent = `Welcome, ${currentUser.user_metadata?.display_name || "student"}.`;
  $("#stat-groups").textContent = allMine.length;
  $("#stat-open").textContent = groupsCache.filter(g => g.visibility === "public").length;
  if (myGroupIds.size) {
    const taskCount = await supabase.from("study_tasks").select("id", {count:"exact", head:true}).in("group_id", [...myGroupIds]);
    $("#stat-tasks").textContent = taskCount.error ? "—" : (taskCount.count ?? 0);
  } else {
    $("#stat-tasks").textContent = "0";
  }
  $("#recent-groups").innerHTML = allMine.slice(0,3).map(g => groupCard(g,true)).join("") || `<p class="muted">You haven't joined a group yet. Find one to get started.</p>`;
  $("#my-groups").innerHTML = allMine.map(g => groupCard(g,true)).join("") || `<p class="muted">Your groups will appear here.</p>`;
  renderAllGroups();
  message(statusMessage, "");
}
function renderAllGroups() {
  const term = ($("#group-search").value || "").toLowerCase().trim();
  const visible = groupsCache.filter(g => g.visibility === "public" && `${g.name} ${g.subject} ${g.description}`.toLowerCase().includes(term));
  $("#all-groups").innerHTML = visible.map(g => groupCard(g)).join("") || `<p class="muted">No groups match that search yet. Create the first one.</p>`;
}
async function openGroup(id) {
  const group = groupsCache.find(g => g.id === id);
  if (!group) return;
  if (!myGroupIds.has(id)) {
    const {error} = await supabase.from("group_members").insert({group_id:id,user_id:currentUser.id,role:"member"});
    if (error) { message(statusMessage, error.message, true); return; }
    myGroupIds.add(id);
  }
  currentGroup = group;
  if (chatChannel) { await supabase.removeChannel(chatChannel); chatChannel = null; }
  $("#group-detail-view").classList.remove("hidden");
  document.querySelectorAll(".content-view").forEach(v => v.classList.add("hidden"));
  $("#detail-name").textContent = group.name;
  $("#detail-subject").textContent = group.subject || "STUDY GROUP";
  $("#detail-description").textContent = group.description || "Learn together and support one another.";
  $("#detail-visibility").textContent = group.visibility;
  $("#create-invite-btn").classList.toggle("hidden", group.visibility !== "private");
  $("#group-invite-result").textContent = "";
  await loadGroupContent();
  switchDetailTab("chat");
  await loadChat();
  subscribeToChat(group.id);
}
async function loadGroupContent() {
  if (!currentGroup) return;
  const [tasks, notes, sessions] = await Promise.all([
    supabase.from("study_tasks").select("*").eq("group_id",currentGroup.id).order("created_at",{ascending:false}),
    supabase.from("study_notes").select("*").eq("group_id",currentGroup.id).order("updated_at",{ascending:false}),
    supabase.from("study_sessions").select("*").eq("group_id",currentGroup.id).order("starts_at",{ascending:true})
  ]);
  if (tasks.error || notes.error || sessions.error) {
    message(statusMessage, tasks.error?.message || notes.error?.message || sessions.error?.message, true); return;
  }
  const {data:membership} = await supabase.from("group_members").select("role").eq("group_id",currentGroup.id).eq("user_id",currentUser.id).maybeSingle();
  const canModerate = ["owner","moderator"].includes(membership?.role);
  $("#reports-tab").classList.toggle("hidden", !canModerate);
  if (canModerate) await loadReports();
  $("#task-list").innerHTML = (tasks.data || []).map(t => `<div class="item-row"><label><input type="checkbox" data-task-check="${t.id}" ${t.completed ? "checked" : ""}><span><h3>${escapeText(t.title)}</h3><p>${safeDate(t.due_at)}</p></span></label><button class="text-button" data-task-delete="${t.id}">Delete</button></div>`).join("") || `<p class="muted">No tasks yet. Add the first one above.</p>`;
  $("#note-list").innerHTML = (notes.data || []).map(n => `<article class="group-card note-card"><h3>${escapeText(n.title)}</h3><p>${escapeText(n.content)}</p><div class="group-meta"><span>Shared group note</span></div></article>`).join("") || `<p class="muted">No shared notes yet.</p>`;
  $("#session-list").innerHTML = (sessions.data || []).map(s => `<div class="item-row"><div><h3>${escapeText(s.title)}</h3><p>${safeDate(s.starts_at)} · ${s.duration_minutes} minutes</p></div></div>`).join("") || `<p class="muted">No sessions scheduled yet.</p>`;
}
async function loadChat() {
  if (!currentGroup) return;
  $("#chat-messages").innerHTML = `<p class="muted">Loading messages…</p>`;
  const {data,error} = await supabase.from("group_messages").select("id,group_id,sender_id,content,created_at,edited_at")
    .eq("group_id",currentGroup.id).order("created_at",{ascending:true}).limit(100);
  if (error) { message(statusMessage,error.message,true); return; }
  chatMessages = data || [];
  await enrichAndRenderChat();
}
async function enrichAndRenderChat() {
  const ids = [...new Set(chatMessages.map(m => m.sender_id))];
  let names = {};
  if (ids.length) {
    const {data} = await supabase.from("profiles").select("id,display_name").in("id",ids);
    (data || []).forEach(p => names[p.id] = p.display_name);
  }
  const box = $("#chat-messages");
  box.innerHTML = chatMessages.map(m => {
    const own = m.sender_id === currentUser.id;
    const who = own ? "You" : (names[m.sender_id] || "Student");
    return `<article class="chat-message ${own ? "own" : ""}"><div class="chat-meta"><b>${escapeText(who)}</b><time>${safeDate(m.created_at)}</time></div><p>${escapeText(m.content)}</p>${own ? "" : `<button class="text-button report-message-btn" data-report-message="${m.id}" type="button">Report</button>`}</article>`;
  }).join("") || `<div class="chat-empty"><span>✦</span><b>Start the conversation</b><p class="muted">Share a question, explain an idea or encourage your group.</p></div>`;
  box.scrollTop = box.scrollHeight;
}
async function loadReports() {
  if (!currentGroup) return;
  const {data,error} = await supabase.from("group_reports")
    .select("id,message_id,reporter_id,reason,details,status,created_at,message:group_messages(content,sender_id)")
    .eq("group_id",currentGroup.id).order("created_at",{ascending:false});
  if (error) { message(statusMessage,error.message,true); return; }
  $("#report-list").innerHTML = (data || []).map(r => {
    const reportText = r.reason.replaceAll("_"," ");
    return `<div class="item-row report-row"><div><h3>${escapeText(reportText)} · ${escapeText(r.status)}</h3><p><b>Reported message:</b> ${escapeText(r.message?.content || "Message no longer available")}</p><p>${escapeText(r.details || "No additional details")}</p><p>${safeDate(r.created_at)}</p></div><div class="report-actions"><button class="text-button" data-report-resolve="${r.id}" type="button">Mark resolved</button><button class="text-button" data-report-delete-message="${r.message_id}" type="button">Delete message</button></div></div>`;
  }).join("") || `<p class="muted">No reports in this group.</p>`;
}
function subscribeToChat(groupId) {
  if (chatChannel) supabase.removeChannel(chatChannel);
  chatChannel = supabase.channel(`ny-chat-${groupId}`)
    .on("postgres_changes", {event:"INSERT",schema:"public",table:"group_messages",filter:`group_id=eq.${groupId}`}, payload => {
      if (!chatMessages.some(m => m.id === payload.new.id)) {
        chatMessages.push(payload.new);
        if (chatMessages.length > 100) chatMessages = chatMessages.slice(-100);
        enrichAndRenderChat();
      }
    })
    .subscribe();
}

function switchDetailTab(name) {
  document.querySelectorAll("[data-detail-tab]").forEach(b => b.classList.toggle("active",b.dataset.detailTab===name));
  document.querySelectorAll(".detail-pane").forEach(p => p.classList.add("hidden"));
  $(`#detail-${name}`).classList.remove("hidden");
}

document.querySelectorAll("[data-auth-tab]").forEach(b => b.addEventListener("click", () => showAuth(b.dataset.authTab)));
$("#login-form").addEventListener("submit", async e => {
  e.preventDefault(); message(authMessage,"Signing in…");
  const data = Object.fromEntries(new FormData(e.currentTarget));
  const {error} = await supabase.auth.signInWithPassword({email:data.email,password:data.password});
  message(authMessage,error?.message || "Signed in.",!!error);
});
$("#signup-form").addEventListener("submit", async e => {
  e.preventDefault(); message(authMessage,"Creating your account…");
  const data = Object.fromEntries(new FormData(e.currentTarget));
  const {data:result,error} = await supabase.auth.signUp({
    email:data.email,password:data.password,
    options:{data:{display_name:data.display_name.trim()}}
  });
  if (error) return message(authMessage,error.message,true);
  if (!result.session) message(authMessage,"Account created. Check your email for a confirmation link, then log in.");
  else message(authMessage,"Account created. Welcome to NY Academy!");
});
$("#signout-btn").addEventListener("click", async () => { await supabase.auth.signOut(); });
document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => setMainView(b.dataset.view)));
$("#new-group-shortcut").addEventListener("click", () => $("#create-dialog").showModal());
$("#quick-create").addEventListener("click", () => $("#create-dialog").showModal());
$("#show-create").addEventListener("click", () => $("#create-dialog").showModal());
$("#close-dialog").addEventListener("click", () => $("#create-dialog").close());
$("#group-search").addEventListener("input",renderAllGroups);
$("#close-report-dialog").addEventListener("click", () => $("#report-dialog").close());
$("#chat-messages").addEventListener("click", e => {
  const button = e.target.closest("[data-report-message]");
  if (!button) return;
  $("#report-form").elements.message_id.value = button.dataset.reportMessage;
  $("#report-dialog").showModal();
});
$("#report-form").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.currentTarget));
  const {error} = await supabase.from("group_reports").insert({
    group_id:currentGroup.id,message_id:data.message_id,reporter_id:currentUser.id,
    reason:data.reason,details:data.details.trim()
  });
  if (error) return message(statusMessage,error.message,true);
  $("#report-dialog").close(); e.currentTarget.reset();
  message(statusMessage,"Report sent to the group admins. Thank you.");
});
$("#report-list").addEventListener("click", async e => {
  const resolve = e.target.closest("[data-report-resolve]");
  if (resolve) {
    const {error} = await supabase.from("group_reports").update({status:"resolved",reviewed_by:currentUser.id}).eq("id",resolve.dataset.reportResolve);
    if (error) message(statusMessage,error.message,true); else await loadReports();
  }
  const remove = e.target.closest("[data-report-delete-message]");
  if (remove && currentGroup && confirm("Delete this reported message? This cannot be undone.")) {
    const {error} = await supabase.from("group_messages").delete().eq("id",remove.dataset.reportDeleteMessage);
    if (error) message(statusMessage,error.message,true);
    else { chatMessages=chatMessages.filter(m=>m.id!==remove.dataset.reportDeleteMessage); await enrichAndRenderChat(); await loadReports(); }
  }
});
$("#join-private-form").addEventListener("submit", async e => {
  e.preventDefault();
  const field = e.currentTarget.elements.invite_code;
  const output = $("#invite-result");
  message(output, "Checking invitation…");
  const {data,error} = await supabase.rpc("join_private_group", {p_invite_code:field.value.trim()});
  if (error) return message(output, error.message, true);
  e.currentTarget.reset();
  await loadDashboard();
  message(output, "You joined the private group. Opening it…");
  await openGroup(data);
});
$("#create-invite-btn").addEventListener("click", async () => {
  if (!currentGroup) return;
  const button = $("#create-invite-btn");
  button.disabled = true;
  const {data,error} = await supabase.rpc("create_private_group_invite", {p_group_id:currentGroup.id});
  button.disabled = false;
  if (error) return message($("#group-invite-result"), error.message, true);
  $("#group-invite-result").textContent = "Invite code (valid for 7 days, up to 20 uses): " + data;
});
document.body.addEventListener("click", async e => {
  const open = e.target.closest("[data-open-group]");
  if (open) await openGroup(open.dataset.openGroup);
  const del = e.target.closest("[data-task-delete]");
  if (del && currentGroup) {
    const {error} = await supabase.from("study_tasks").delete().eq("id",del.dataset.taskDelete);
    if (error) message(statusMessage,error.message,true); else await loadGroupContent();
  }
});
document.querySelectorAll("[data-detail-tab]").forEach(b => b.addEventListener("click", () => switchDetailTab(b.dataset.detailTab)));
$("#back-groups").addEventListener("click", () => { currentGroup=null; setMainView("groups"); loadDashboard(); });
$("#create-group-form").addEventListener("submit", async e => {
  e.preventDefault(); const data=Object.fromEntries(new FormData(e.currentTarget));
  const {data:group,error}=await supabase.from("study_groups").insert({
    name:data.name.trim(),subject:data.subject.trim()||"General",description:data.description.trim(),
    visibility:data.visibility,created_by:currentUser.id
  }).select().single();
  if(error) return message(statusMessage,error.message,true);
  $("#create-dialog").close(); e.currentTarget.reset();
  await loadDashboard(); await openGroup(group.id);
});
$("#task-form").addEventListener("submit", async e => {
  e.preventDefault(); const data=Object.fromEntries(new FormData(e.currentTarget));
  const {error}=await supabase.from("study_tasks").insert({
    group_id:currentGroup.id,title:data.title.trim(),due_at:data.due_at?new Date(data.due_at).toISOString():null,created_by:currentUser.id
  });
  if(error) message(statusMessage,error.message,true); else {e.currentTarget.reset();await loadGroupContent();}
});
$("#task-list").addEventListener("change",async e=>{
  const id=e.target.dataset.taskCheck;if(!id)return;
  const {error}=await supabase.from("study_tasks").update({completed:e.target.checked}).eq("id",id);
  if(error)message(statusMessage,error.message,true);
});
$("#note-form").addEventListener("submit",async e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
  const {error}=await supabase.from("study_notes").insert({group_id:currentGroup.id,title:data.title.trim(),content:data.content.trim(),created_by:currentUser.id});
  if(error)message(statusMessage,error.message,true);else{e.currentTarget.reset();await loadGroupContent();}
});
$("#session-form").addEventListener("submit",async e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
  const {error}=await supabase.from("study_sessions").insert({group_id:currentGroup.id,title:data.title.trim(),starts_at:new Date(data.starts_at).toISOString(),duration_minutes:Number(data.duration_minutes),created_by:currentUser.id});
  if(error)message(statusMessage,error.message,true);else{e.currentTarget.reset();await loadGroupContent();}
});

$("#chat-form").addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentGroup || !currentUser) return;
  const form = e.currentTarget;
  const field = form.elements.content;
  const content = field.value.trim();
  if (!content) return;
  const send = form.querySelector("button[type=submit]");
  send.disabled = true; send.textContent = "Sending…";
  const {error} = await supabase.from("group_messages").insert({
    group_id:currentGroup.id, sender_id:currentUser.id, content
  });
  send.disabled = false; send.textContent = "Send";
  if (error) message(statusMessage,error.message,true);
  else { field.value = ""; field.focus(); }
});

supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  if (!currentUser) {
    if (chatChannel) { void supabase.removeChannel(chatChannel); chatChannel=null; }
    currentGroup=null; showAuth(); return;
  }
  showApp();
  queueMicrotask(() => { loadDashboard(); setMainView("overview"); });
});
const {data:{session}} = await supabase.auth.getSession();
currentUser = session?.user || null;
if (currentUser) { showApp(); await loadDashboard(); } else showAuth();
