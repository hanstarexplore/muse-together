// app.js 只负责“怎么运转”：数据、逻辑、把数据画到页面上、到点发通知。
// 这是一个最简易 App，但已经包含真实软件的五个核心部分：
// 1. 数据模型（任务长什么样）
// 2. 增删改查（添加、完成、删除、展示）
// 3. 持久化存储（刷新页面数据不丢）
// 4. 界面渲染（数据变化后重新画列表）
// 5. 定时提醒（检查时间、申请权限、发系统通知）

// ---------- 1. 数据层 ----------

// localStorage 是浏览器自带的本地存储，类似一个超小型的数据库。
// 我们把所有任务以 JSON 字符串的形式存在这个键下面。
const STORAGE_KEY = "course-reminder-tasks";

// 一个任务就是一个对象，例如：
// {
//   id: 1735210000000,
//   name: "实验7",
//   deadline: "2026-12-28T13:12",
//   remindBefore: 30,        // 提前多少分钟提醒，0 表示到点提醒
//   notifiedAt: null,        // 已经提醒过的时间戳，防止重复弹通知
//   done: false
// }
let tasks = loadTasks();

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // 兼容旧版本任务：没有提前提醒字段的，默认提前 30 分钟。
    return parsed.map((task) => ({
      remindBefore: 30,
      notifiedAt: null,
      ...task,
    }));
  } catch (error) {
    // 数据损坏时不要让整个 App 崩掉，退回空列表。
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// ---------- 2. 业务逻辑层 ----------

function addTask(name, deadline, remindBefore) {
  const task = {
    id: Date.now(), // 用当前时间戳当唯一编号，简单够用
    name: name,
    deadline: deadline, // 可能是空字符串，表示没设截止时间
    remindBefore: remindBefore,
    notifiedAt: null,
    done: false,
  };
  tasks.push(task);
  saveTasks();
  render();
  // 新任务如果已经到了提醒时间，马上检查一次，不用等下一轮定时器。
  checkReminders();
}

function toggleTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  task.done = !task.done;
  // 重新取消完成时，如果提醒时间还没过，允许它之后再提醒一次。
  if (!task.done && remindTime(task) > Date.now()) task.notifiedAt = null;
  saveTasks();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter((item) => item.id !== id);
  saveTasks();
  render();
}

// 排序规则：未完成的排前面；同组里截止时间早的排前面；没设截止时间的排最后。
function sortedTasks() {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return a.deadline.localeCompare(b.deadline);
  });
}

function isOverdue(task) {
  if (task.done || !task.deadline) return false;
  return new Date(task.deadline).getTime() < Date.now();
}

// 提醒时刻 = 截止时间 - 提前分钟数。没设截止时间返回 Infinity（永不提醒）。
function remindTime(task) {
  if (!task.deadline) return Infinity;
  const deadlineMs = new Date(task.deadline).getTime();
  if (Number.isNaN(deadlineMs)) return Infinity;
  return deadlineMs - (task.remindBefore || 0) * 60 * 1000;
}

function formatDeadline(deadline) {
  if (!deadline) return "未设置截止时间";
  const date = new Date(deadline);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    "截止：" +
    date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
    " " + pad(date.getHours()) + ":" + pad(date.getMinutes())
  );
}

function formatRemindBefore(task) {
  if (!task.deadline) return "";
  const minutes = task.remindBefore || 0;
  if (minutes === 0) return "到点提醒";
  if (minutes === 1440) return "提前 1 天提醒";
  if (minutes % 60 === 0) return "提前 " + minutes / 60 + " 小时提醒";
  return "提前 " + minutes + " 分钟提醒";
}

// ---------- 3. 通知层 ----------

const notifyBtn = document.getElementById("notifyBtn");
const notifyStatus = document.getElementById("notifyStatus");
let serviceWorkerRegistration = null;

// 注册 Service Worker。它负责在页面切到后台时发通知、处理点通知回 App。
// 注意：它不能在浏览器被系统彻底杀掉后自己醒来，这是网页的先天限制。
async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    serviceWorkerRegistration = await navigator.serviceWorker.register("sw.js");
    return serviceWorkerRegistration;
  } catch (error) {
    return null;
  }
}

function notificationSupported() {
  return "Notification" in window;
}

function updateNotifyUI() {
  if (!notificationSupported()) {
    notifyBtn.disabled = true;
    notifyBtn.textContent = "此浏览器不支持通知";
    notifyStatus.textContent = "请用 Chrome 打开这个页面，再开启通知。";
    return;
  }
  if (Notification.permission === "granted") {
    notifyBtn.textContent = "发送一条测试通知";
    notifyStatus.textContent = "通知已开启。任务到提醒时间会弹通知；请不要把浏览器彻底关掉或清后台。";
  } else if (Notification.permission === "denied") {
    notifyBtn.textContent = "通知已被浏览器拒绝";
    notifyStatus.textContent = "请到浏览器设置里，找到这个网站，把通知权限改成允许，然后刷新页面。";
  } else {
    notifyBtn.textContent = "开启到点通知";
    notifyStatus.textContent = "通知未开启。点上面的按钮，浏览器弹窗时选择允许。";
  }
}

// 真正把通知弹出来：优先走 Service Worker（后台也能发），不行再用页面通知。
async function showTaskNotification(title, body, tag) {
  if (!notificationSupported() || Notification.permission !== "granted") return false;
  const options = {
    body: body,
    icon: "icon.svg",
    badge: "icon.svg",
    tag: tag,
    renotify: true,
    data: { url: "./" },
  };
  try {
    const registration =
      serviceWorkerRegistration ||
      (await navigator.serviceWorker.getRegistration()) ||
      (await registerServiceWorker());
    if (registration && registration.showNotification) {
      await registration.showNotification(title, options);
      return true;
    }
  } catch (error) {
    // Service Worker 不可用时，下面退回普通页面通知。
  }
  try {
    new Notification(title, options);
    return true;
  } catch (error) {
    return false;
  }
}

async function handleNotifyButton() {
  if (!notificationSupported()) return;
  await registerServiceWorker();
  if (Notification.permission === "default") {
    // 浏览器规定：申请权限必须由用户点击触发，不能一打开页面就弹。
    await Notification.requestPermission();
    updateNotifyUI();
  }
  if (Notification.permission === "granted") {
    await showTaskNotification(
      "课程任务提醒已开启",
      "到提醒时间，我会在这里叫你。先添加一个带截止时间的任务试试吧。",
      "course-reminder-test"
    );
    checkReminders();
  }
}

// 每 20 秒检查一次：有没有任务到了提醒时间、还没提醒过、也没完成。
// 页面切回前台时也会立刻检查，把后台错过的提醒补上。
async function checkReminders() {
  if (!notificationSupported() || Notification.permission !== "granted") return;
  const now = Date.now();
  let changed = false;
  for (const task of tasks) {
    if (task.done || task.notifiedAt) continue;
    if (remindTime(task) > now) continue;
    const overdue = isOverdue(task);
    const sent = await showTaskNotification(
      overdue ? "任务已到截止时间" : "课程任务提醒",
      task.name + "（" + formatDeadline(task.deadline) + "）",
      "course-task-" + task.id
    );
    if (sent) {
      task.notifiedAt = now;
      changed = true;
    }
  }
  if (changed) {
    saveTasks();
    render();
  }
}

// ---------- 4. 界面渲染层 ----------

// 拿到页面上几个固定元素。id 对应 index.html 里的 id。
const nameInput = document.getElementById("taskName");
const deadlineInput = document.getElementById("taskDeadline");
const remindBeforeInput = document.getElementById("remindBefore");
const addBtn = document.getElementById("addBtn");
const taskList = document.getElementById("taskList");
const summary = document.getElementById("summary");
const emptyTip = document.getElementById("emptyTip");

// 核心思想：界面永远根据数据重新画。
// 数据一变就调用 render()，不用手动去改页面上的每一个角落。
function render() {
  taskList.innerHTML = "";

  for (const task of sortedTasks()) {
    const li = document.createElement("li");
    li.className = "task-item";
    if (task.done) li.classList.add("done");
    if (isOverdue(task)) li.classList.add("overdue");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.addEventListener("change", () => toggleTask(task.id));

    const main = document.createElement("div");
    main.className = "task-main";

    const nameEl = document.createElement("div");
    nameEl.className = "task-name";
    // 用 textContent 而不是 innerHTML 填用户输入，能防止把输入当代码执行。
    nameEl.textContent = task.name;

    const deadlineEl = document.createElement("div");
    deadlineEl.className = "task-deadline";
    const remindText = formatRemindBefore(task);
    deadlineEl.textContent =
      formatDeadline(task.deadline) +
      (remindText ? " · " + remindText : "") +
      (task.notifiedAt && !task.done ? " · 已提醒" : "") +
      (isOverdue(task) ? "（已逾期）" : "");

    main.appendChild(nameEl);
    main.appendChild(deadlineEl);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.type = "button";
    deleteBtn.textContent = "删除";
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    li.appendChild(checkbox);
    li.appendChild(main);
    li.appendChild(deleteBtn);
    taskList.appendChild(li);
  }

  const doneCount = tasks.filter((task) => task.done).length;
  summary.textContent = tasks.length === 0
    ? ""
    : "共 " + tasks.length + " 个任务，已完成 " + doneCount + " 个，还剩 " + (tasks.length - doneCount) + " 个。";

  emptyTip.style.display = tasks.length === 0 ? "block" : "none";
}

// ---------- 5. 事件绑定：把用户操作接到逻辑上 ----------

function handleAdd() {
  const name = nameInput.value.trim();
  if (!name) {
    alert("先写一下任务名称吧。");
    nameInput.focus();
    return;
  }
  addTask(name, deadlineInput.value, Number(remindBeforeInput.value) || 0);
  nameInput.value = "";
  deadlineInput.value = "";
  nameInput.focus();
}

addBtn.addEventListener("click", handleAdd);
notifyBtn.addEventListener("click", handleNotifyButton);

// 在任务名输入框里按回车，也能添加。
nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") handleAdd();
});

// 页面切回前台、重新获得焦点时，立刻补查一次提醒。
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkReminders();
});
window.addEventListener("focus", checkReminders);

// 页面打开时：先画列表，注册 Service Worker，更新通知按钮状态，
// 然后每 20 秒检查一次有没有任务到提醒时间。
render();
updateNotifyUI();
registerServiceWorker().then(() => {
  updateNotifyUI();
  checkReminders();
});
setInterval(checkReminders, 20000);
