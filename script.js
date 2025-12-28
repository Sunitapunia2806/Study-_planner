// ===== Database Manager (IndexedDB) =====
class DatabaseManager {
    constructor() {
        this.dbName = 'StudyPlannerDB';
        this.version = 1;
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                // Tasks store
                if (!db.objectStoreNames.contains('tasks')) {
                    const taskStore = db.createObjectStore('tasks', { keyPath: 'id', autoIncrement: true });
                    taskStore.createIndex('dueDate', 'dueDate', { unique: false });
                    taskStore.createIndex('completed', 'completed', { unique: false });
                    taskStore.createIndex('priority', 'priority', { unique: false });
                }

                // Schedule store
                if (!db.objectStoreNames.contains('schedule')) {
                    const scheduleStore = db.createObjectStore('schedule', { keyPath: 'id', autoIncrement: true });
                    scheduleStore.createIndex('date', 'date', { unique: false });
                    scheduleStore.createIndex('time', 'time', { unique: false });
                }

                // Notes store
                if (!db.objectStoreNames.contains('notes')) {
                    const notesStore = db.createObjectStore('notes', { keyPath: 'id', autoIncrement: true });
                    notesStore.createIndex('subject', 'subject', { unique: false });
                    notesStore.createIndex('date', 'date', { unique: false });
                }

                // Statistics store
                if (!db.objectStoreNames.contains('statistics')) {
                    const statsStore = db.createObjectStore('statistics', { keyPath: 'id', autoIncrement: true });
                    statsStore.createIndex('date', 'date', { unique: false });
                }

                // Settings store
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }
            };
        });
    }

    async add(storeName, data) {
        const transaction = this.db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        return store.add(data);
    }

    async getAll(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async get(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async update(storeName, data) {
        const transaction = this.db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        return store.put(data);
    }

    async delete(storeName, id) {
        const transaction = this.db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        return store.delete(id);
    }

    async query(storeName, indexName, range) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const index = store.index(indexName);
            const request = index.getAll(range);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
}

// ===== Study Planner Application =====
class StudyPlanner {
    constructor() {
        this.db = new DatabaseManager();
        this.currentSection = 'dashboard';
        this.currentMonth = new Date().getMonth();
        this.currentYear = new Date().getFullYear();
        this.timerInterval = null;
        this.timerSeconds = 25 * 60;
        this.timerRunning = false;
        this.timerType = 'focus'; // 'focus', 'shortBreak', 'longBreak'
        this.pomodoroCount = 0;
        this.currentNoteId = null;
        this.charts = {};
        this.motivationalThoughts = [
            "Success is the sum of small efforts repeated day in and day out.",
            "The only way to do great work is to love what you do.",
            "Don't watch the clock; do what it does. Keep going.",
            "The future belongs to those who believe in the beauty of their dreams.",
            "Education is the most powerful weapon which you can use to change the world.",
            "The expert in anything was once a beginner.",
            "Your limitation—it's only your imagination.",
            "Push yourself, because no one else is going to do it for you.",
            "Great things never come from comfort zones.",
            "Dream it. Wish it. Do it.",
            "Success doesn't just find you. You have to go out and get it.",
            "The harder you work for something, the greater you'll feel when you achieve it.",
            "Dream bigger. Do bigger.",
            "Don't stop when you're tired. Stop when you're done.",
            "Wake up with determination. Go to bed with satisfaction.",
            "Do something today that your future self will thank you for.",
            "Little things make big things happen.",
            "It's going to be hard, but hard does not mean impossible.",
            "Don't wait for opportunity. Create it.",
            "The way to get started is to quit talking and begin doing.",
            "Focus on your goal. Don't look in any direction but ahead.",
            "You don't have to be great to start, but you have to start to be great.",
            "The only person you should try to be better than is the person you were yesterday.",
            "Motivation comes from working on things we care about.",
            "It always seems impossible until it's done.",
            "If the plan doesn't work, change the plan, but never the goal.",
            "A goal without a plan is just a wish.",
            "The secret of getting ahead is getting started.",
            "Dreams don't work unless you do.",
            "Great things take time."
        ];
        this.currentThoughtIndex = 0;
        this.thoughtInterval = null;
    }

    async init() {
        try {
            await this.db.init();
            this.setupEventListeners();
            this.loadTheme();
            await this.loadDashboard();
            this.showSection('dashboard');
            this.startMotivationalThoughts();
            this.showToast('Study Planner loaded successfully!', 'success');
        } catch (error) {
            console.error('Initialization error:', error);
            this.showToast('Error initializing application', 'error');
        }
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.getAttribute('data-section');
                this.showSection(section);
            });
        });

        // Theme toggle
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

        // Task form
        document.getElementById('taskForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addTask();
        });

        // Task filters
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.filterTasks(btn.getAttribute('data-filter'));
            });
        });

        // Schedule form
        document.getElementById('scheduleForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addSchedule();
        });

        // Calendar navigation
        document.getElementById('prevMonth').addEventListener('click', () => this.navigateMonth(-1));
        document.getElementById('nextMonth').addEventListener('click', () => this.navigateMonth(1));

        // Timer controls
        document.getElementById('startTimer').addEventListener('click', () => this.startTimer());
        document.getElementById('pauseTimer').addEventListener('click', () => this.pauseTimer());
        document.getElementById('resetTimer').addEventListener('click', () => this.resetTimer());

        // Timer settings
        ['focusDuration', 'shortBreak', 'longBreak'].forEach(id => {
            document.getElementById(id).addEventListener('change', () => this.updateTimerSettings());
        });

        // Notes
        document.getElementById('newNoteBtn').addEventListener('click', () => this.createNewNote());
        document.getElementById('saveNote').addEventListener('click', () => this.saveNote());
        document.getElementById('deleteNote').addEventListener('click', () => this.deleteNote());

        // Set default date to today
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('taskDueDate').value = today;
        document.getElementById('scheduleDate').value = today;
        document.getElementById('noteDate').value = today;
    }

    // ===== Navigation =====
    showSection(section) {
        document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        
        document.getElementById(section).classList.add('active');
        document.querySelector(`[data-section="${section}"]`).classList.add('active');
        
        this.currentSection = section;

        // Load section-specific data
        if (section === 'dashboard') {
            this.loadDashboard();
        } else if (section === 'tasks') {
            this.loadTasks();
        } else if (section === 'schedule') {
            this.loadSchedule();
        } else if (section === 'stats') {
            this.loadStatistics();
        }
    }

    // ===== Theme Management =====
    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        this.updateThemeIcon(newTheme);
    }

    loadTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', savedTheme);
        this.updateThemeIcon(savedTheme);
    }

    updateThemeIcon(theme) {
        const icon = document.querySelector('#themeToggle i');
        icon.className = theme === 'light' ? 'bx bx-sun' : 'bx bx-moon';
    }

    // ===== Task Management =====
    async addTask() {
        const task = {
            title: document.getElementById('taskTitle').value,
            subject: document.getElementById('taskSubject').value,
            priority: document.getElementById('taskPriority').value,
            dueDate: document.getElementById('taskDueDate').value,
            estimatedTime: parseFloat(document.getElementById('taskEstimatedTime').value),
            description: document.getElementById('taskDescription').value,
            completed: false,
            createdAt: new Date().toISOString()
        };

        try {
            await this.db.add('tasks', task);
            document.getElementById('taskForm').reset();
            const today = new Date().toISOString().split('T')[0];
            document.getElementById('taskDueDate').value = today;
            this.showToast('Task added successfully!', 'success');
            this.loadTasks();
            this.loadDashboard();
        } catch (error) {
            console.error('Error adding task:', error);
            this.showToast('Error adding task', 'error');
        }
    }

    async loadTasks(filter = 'all') {
        try {
            const tasks = await this.db.getAll('tasks');
            this.displayTasks(tasks, filter);
        } catch (error) {
            console.error('Error loading tasks:', error);
        }
    }

    displayTasks(tasks, filter = 'all') {
        const container = document.getElementById('tasksList');
        
        let filteredTasks = tasks;
        if (filter === 'pending') {
            filteredTasks = tasks.filter(t => !t.completed);
        } else if (filter === 'completed') {
            filteredTasks = tasks.filter(t => t.completed);
        } else if (filter === 'high') {
            filteredTasks = tasks.filter(t => t.priority === 'high' && !t.completed);
        }

        if (filteredTasks.length === 0) {
            container.innerHTML = '<p class="empty-state">No tasks found. Create your first task!</p>';
            return;
        }

        // Sort by due date and priority
        filteredTasks.sort((a, b) => {
            if (a.completed !== b.completed) return a.completed ? 1 : -1;
            if (a.priority === 'high' && b.priority !== 'high') return -1;
            if (b.priority === 'high' && a.priority !== 'high') return 1;
            return new Date(a.dueDate) - new Date(b.dueDate);
        });

        container.innerHTML = filteredTasks.map(task => `
            <div class="task-item ${task.completed ? 'completed' : ''}" data-id="${task.id}">
                <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} 
                       onchange="app.toggleTaskComplete(${task.id})">
                <div class="task-content">
                    <div class="task-header">
                        <div>
                            <div class="task-title">${this.escapeHtml(task.title)}</div>
                            <div class="task-meta">
                                <span><i class='bx bx-book'></i> ${this.escapeHtml(task.subject)}</span>
                                <span><i class='bx bx-calendar'></i> ${this.formatDate(task.dueDate)}</span>
                                <span><i class='bx bx-time'></i> ${task.estimatedTime}h</span>
                            </div>
                        </div>
                        <span class="task-priority ${task.priority}">${task.priority}</span>
                    </div>
                    ${task.description ? `<p style="margin-top: 0.5rem; color: var(--text-secondary); font-size: 0.9rem;">${this.escapeHtml(task.description)}</p>` : ''}
                </div>
                <div class="task-actions">
                    <button class="task-action-btn delete" onclick="app.deleteTask(${task.id})" title="Delete">
                        <i class='bx bx-trash'></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    filterTasks(filter) {
        this.loadTasks(filter);
    }

    async toggleTaskComplete(id) {
        try {
            const task = await this.db.get('tasks', id);
            task.completed = !task.completed;
            if (task.completed) {
                task.completedAt = new Date().toISOString();
                await this.recordTaskCompletion(task);
            }
            await this.db.update('tasks', task);
            this.loadTasks();
            this.loadDashboard();
            this.showToast(task.completed ? 'Task completed!' : 'Task marked as pending', 'success');
        } catch (error) {
            console.error('Error toggling task:', error);
            this.showToast('Error updating task', 'error');
        }
    }

    async deleteTask(id) {
        if (confirm('Are you sure you want to delete this task?')) {
            try {
                await this.db.delete('tasks', id);
                this.showToast('Task deleted', 'success');
                this.loadTasks();
                this.loadDashboard();
            } catch (error) {
                console.error('Error deleting task:', error);
                this.showToast('Error deleting task', 'error');
            }
        }
    }

    async recordTaskCompletion(task) {
        const stat = {
            date: new Date().toISOString().split('T')[0],
            type: 'task',
            subject: task.subject,
            duration: task.estimatedTime || 0,
            taskId: task.id
        };
        await this.db.add('statistics', stat);
    }

    // ===== Schedule Management =====
    async addSchedule() {
        const schedule = {
            subject: document.getElementById('scheduleSubject').value,
            date: document.getElementById('scheduleDate').value,
            time: document.getElementById('scheduleTime').value,
            duration: parseInt(document.getElementById('scheduleDuration').value),
            topic: document.getElementById('scheduleTopic').value || '',
            createdAt: new Date().toISOString()
        };

        try {
            await this.db.add('schedule', schedule);
            document.getElementById('scheduleForm').reset();
            const today = new Date().toISOString().split('T')[0];
            document.getElementById('scheduleDate').value = today;
            this.showToast('Study session scheduled!', 'success');
            this.loadSchedule();
            this.loadDashboard();
        } catch (error) {
            console.error('Error adding schedule:', error);
            this.showToast('Error adding schedule', 'error');
        }
    }

    async loadSchedule() {
        try {
            const schedules = await this.db.getAll('schedule');
            this.renderCalendar();
            this.displayUpcomingSessions(schedules);
        } catch (error) {
            console.error('Error loading schedule:', error);
        }
    }

    async renderCalendar() {
        const schedules = await this.db.getAll('schedule');
        const calendar = document.getElementById('calendar');
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'];
        
        document.getElementById('currentMonth').textContent = 
            `${monthNames[this.currentMonth]} ${this.currentYear}`;

        const firstDay = new Date(this.currentYear, this.currentMonth, 1).getDay();
        const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();
        const today = new Date();
        const isCurrentMonth = today.getMonth() === this.currentMonth && today.getFullYear() === this.currentYear;

        let html = '<div class="calendar-day-header">Sun</div>';
        html += '<div class="calendar-day-header">Mon</div>';
        html += '<div class="calendar-day-header">Tue</div>';
        html += '<div class="calendar-day-header">Wed</div>';
        html += '<div class="calendar-day-header">Thu</div>';
        html += '<div class="calendar-day-header">Fri</div>';
        html += '<div class="calendar-day-header">Sat</div>';

        // Previous month days
        const prevMonthDays = new Date(this.currentYear, this.currentMonth, 0).getDate();
        for (let i = firstDay - 1; i >= 0; i--) {
            const day = prevMonthDays - i;
            html += `<div class="calendar-day other-month">${day}</div>`;
        }

        // Current month days
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const hasSession = schedules.some(s => s.date === dateStr);
            const isToday = isCurrentMonth && day === today.getDate();
            
            let classes = 'calendar-day';
            if (isToday) classes += ' today';
            if (hasSession) classes += ' has-session';
            
            html += `<div class="${classes}" data-date="${dateStr}">${day}</div>`;
        }

        // Next month days
        const totalCells = 42; // 6 weeks * 7 days
        const remainingCells = totalCells - (firstDay + daysInMonth);
        for (let day = 1; day <= remainingCells; day++) {
            html += `<div class="calendar-day other-month">${day}</div>`;
        }

        calendar.innerHTML = html;
    }

    displayUpcomingSessions(schedules) {
        const container = document.getElementById('upcomingSessionsList');
        const today = new Date().toISOString().split('T')[0];
        const now = new Date();
        
        const upcoming = schedules
            .filter(s => {
                const sessionDate = new Date(s.date + 'T' + s.time);
                return sessionDate >= now;
            })
            .sort((a, b) => {
                const dateA = new Date(a.date + 'T' + a.time);
                const dateB = new Date(b.date + 'T' + b.time);
                return dateA - dateB;
            })
            .slice(0, 10);

        if (upcoming.length === 0) {
            container.innerHTML = '<p class="empty-state">No upcoming sessions scheduled.</p>';
            return;
        }

        container.innerHTML = upcoming.map(session => `
            <div class="session-item">
                <div class="session-info">
                    <h4>${this.escapeHtml(session.subject)}</h4>
                    <p>
                        <i class='bx bx-calendar'></i> ${this.formatDate(session.date)} 
                        <i class='bx bx-time'></i> ${this.formatTime(session.time)} 
                        (${session.duration} min)
                        ${session.topic ? ` - ${this.escapeHtml(session.topic)}` : ''}
                    </p>
                </div>
                <div class="session-actions">
                    <button class="task-action-btn delete" onclick="app.deleteSchedule(${session.id})" title="Delete">
                        <i class='bx bx-trash'></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    navigateMonth(direction) {
        this.currentMonth += direction;
        if (this.currentMonth < 0) {
            this.currentMonth = 11;
            this.currentYear--;
        } else if (this.currentMonth > 11) {
            this.currentMonth = 0;
            this.currentYear++;
        }
        this.renderCalendar();
    }

    async deleteSchedule(id) {
        if (confirm('Are you sure you want to delete this session?')) {
            try {
                await this.db.delete('schedule', id);
                this.showToast('Session deleted', 'success');
                this.loadSchedule();
            } catch (error) {
                console.error('Error deleting schedule:', error);
                this.showToast('Error deleting session', 'error');
            }
        }
    }

    // ===== Pomodoro Timer =====
    startTimer() {
        if (this.timerRunning) return;
        
        this.timerRunning = true;
        document.getElementById('startTimer').disabled = true;
        document.getElementById('pauseTimer').disabled = false;

        this.timerInterval = setInterval(() => {
            this.timerSeconds--;
            this.updateTimerDisplay();

            if (this.timerSeconds <= 0) {
                this.completeTimer();
            }
        }, 1000);
    }

    pauseTimer() {
        this.timerRunning = false;
        clearInterval(this.timerInterval);
        document.getElementById('startTimer').disabled = false;
        document.getElementById('pauseTimer').disabled = true;
    }

    resetTimer() {
        this.pauseTimer();
        this.updateTimerSettings();
        this.updateTimerDisplay();
    }

    completeTimer() {
        this.pauseTimer();
        
        if (this.timerType === 'focus') {
            this.pomodoroCount++;
            this.recordPomodoro();
            this.showToast('Focus session complete! Take a break.', 'success');
            
            // Auto-start break
            const breakType = this.pomodoroCount % 4 === 0 ? 'longBreak' : 'shortBreak';
            this.timerType = breakType;
            this.updateTimerSettings();
            this.updateTimerDisplay();
        } else {
            this.showToast('Break complete! Ready to focus?', 'info');
            this.timerType = 'focus';
            this.updateTimerSettings();
            this.updateTimerDisplay();
        }

        this.updateTimerStats();
    }

    updateTimerSettings() {
        const focusDuration = parseInt(document.getElementById('focusDuration').value) || 25;
        const shortBreak = parseInt(document.getElementById('shortBreak').value) || 5;
        const longBreak = parseInt(document.getElementById('longBreak').value) || 15;

        if (this.timerType === 'focus') {
            this.timerSeconds = focusDuration * 60;
        } else if (this.timerType === 'shortBreak') {
            this.timerSeconds = shortBreak * 60;
        } else {
            this.timerSeconds = longBreak * 60;
        }
    }

    updateTimerDisplay() {
        const minutes = Math.floor(this.timerSeconds / 60);
        const seconds = this.timerSeconds % 60;
        document.getElementById('timerDisplay').textContent = 
            `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

        const labels = {
            focus: 'Focus Time',
            shortBreak: 'Short Break',
            longBreak: 'Long Break'
        };
        document.getElementById('timerLabel').textContent = labels[this.timerType];

        // Update progress circle
        const totalSeconds = this.getTotalTimerSeconds();
        const progress = ((totalSeconds - this.timerSeconds) / totalSeconds) * 879.65;
        const circle = document.querySelector('.timer-progress');
        if (circle) {
            circle.style.strokeDashoffset = 879.65 - progress;
        }
    }

    getTotalTimerSeconds() {
        if (this.timerType === 'focus') {
            return (parseInt(document.getElementById('focusDuration').value) || 25) * 60;
        } else if (this.timerType === 'shortBreak') {
            return (parseInt(document.getElementById('shortBreak').value) || 5) * 60;
        } else {
            return (parseInt(document.getElementById('longBreak').value) || 15) * 60;
        }
    }

    async recordPomodoro() {
        const stat = {
            date: new Date().toISOString().split('T')[0],
            type: 'pomodoro',
            duration: parseInt(document.getElementById('focusDuration').value) || 25,
            pomodoroCount: this.pomodoroCount
        };
        await this.db.add('statistics', stat);
        this.loadDashboard();
    }

    async updateTimerStats() {
        try {
            const stats = await this.db.getAll('statistics');
            const pomodoros = stats.filter(s => s.type === 'pomodoro');
            const totalMinutes = pomodoros.reduce((sum, s) => sum + (s.duration || 0), 0);
            const hours = Math.floor(totalMinutes / 60);
            const minutes = totalMinutes % 60;

            document.getElementById('completedPomodoros').textContent = this.pomodoroCount;
            document.getElementById('totalFocusTime').textContent = `${hours}h ${minutes}m`;
        } catch (error) {
            console.error('Error updating timer stats:', error);
        }
    }

    // ===== Notes Management =====
    async createNewNote() {
        this.currentNoteId = null;
        document.getElementById('noteEditor').style.display = 'flex';
        document.getElementById('notePlaceholder').style.display = 'none';
        document.getElementById('noteTitle').value = '';
        document.getElementById('noteContent').value = '';
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('noteDate').value = today;
        this.updateNoteSubjectOptions();
    }

    async loadNotes() {
        try {
            const notes = await this.db.getAll('notes');
            this.displayNotesList(notes);
            this.updateNoteSubjectOptions();
        } catch (error) {
            console.error('Error loading notes:', error);
        }
    }

    displayNotesList(notes) {
        const container = document.getElementById('notesList');
        
        if (notes.length === 0) {
            container.innerHTML = '<p class="empty-state">No notes yet. Create your first note!</p>';
            return;
        }

        const sortedNotes = notes.sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));

        container.innerHTML = sortedNotes.map(note => `
            <div class="note-item ${note.id === this.currentNoteId ? 'active' : ''}" 
                 onclick="app.openNote(${note.id})">
                <div class="note-item-title">${this.escapeHtml(note.title || 'Untitled')}</div>
                <div class="note-item-meta">
                    ${note.subject ? note.subject + ' • ' : ''}${this.formatDate(note.date || note.createdAt)}
                </div>
            </div>
        `).join('');
    }

    async openNote(id) {
        try {
            const note = await this.db.get('notes', id);
            this.currentNoteId = id;
            document.getElementById('noteEditor').style.display = 'flex';
            document.getElementById('notePlaceholder').style.display = 'none';
            document.getElementById('noteTitle').value = note.title || '';
            document.getElementById('noteContent').value = note.content || '';
            document.getElementById('noteSubject').value = note.subject || '';
            document.getElementById('noteDate').value = note.date || new Date().toISOString().split('T')[0];
            this.loadNotes();
        } catch (error) {
            console.error('Error opening note:', error);
        }
    }

    async saveNote() {
        const note = {
            title: document.getElementById('noteTitle').value || 'Untitled',
            content: document.getElementById('noteContent').value,
            subject: document.getElementById('noteSubject').value,
            date: document.getElementById('noteDate').value,
            updatedAt: new Date().toISOString()
        };

        try {
            if (this.currentNoteId) {
                const existingNote = await this.db.get('notes', this.currentNoteId);
                note.id = this.currentNoteId;
                note.createdAt = existingNote.createdAt;
                await this.db.update('notes', note);
                this.showToast('Note updated!', 'success');
            } else {
                note.createdAt = new Date().toISOString();
                const result = await this.db.add('notes', note);
                this.currentNoteId = result;
                this.showToast('Note saved!', 'success');
            }
            this.loadNotes();
        } catch (error) {
            console.error('Error saving note:', error);
            this.showToast('Error saving note', 'error');
        }
    }

    async deleteNote() {
        if (!this.currentNoteId) return;
        
        if (confirm('Are you sure you want to delete this note?')) {
            try {
                await this.db.delete('notes', this.currentNoteId);
                this.currentNoteId = null;
                document.getElementById('noteEditor').style.display = 'none';
                document.getElementById('notePlaceholder').style.display = 'flex';
                this.showToast('Note deleted', 'success');
                this.loadNotes();
            } catch (error) {
                console.error('Error deleting note:', error);
                this.showToast('Error deleting note', 'error');
            }
        }
    }

    async updateNoteSubjectOptions() {
        const select = document.getElementById('noteSubject');
        const currentValue = select.value;
        
        try {
            const tasks = await this.db.getAll('tasks');
            const schedules = await this.db.getAll('schedule');
            const notes = await this.db.getAll('notes');
            
            const subjects = new Set();
            tasks.forEach(t => t.subject && subjects.add(t.subject));
            schedules.forEach(s => s.subject && subjects.add(s.subject));
            notes.forEach(n => n.subject && subjects.add(n.subject));
            
            const options = Array.from(subjects).sort();
            select.innerHTML = '<option value="">Select Subject</option>' +
                options.map(s => `<option value="${this.escapeHtml(s)}">${this.escapeHtml(s)}</option>`).join('');
            
            if (currentValue) {
                select.value = currentValue;
            }
        } catch (error) {
            console.error('Error updating subject options:', error);
        }
    }

    // ===== Dashboard =====
    async loadDashboard() {
        try {
            const tasks = await this.db.getAll('tasks');
            const schedules = await this.db.getAll('schedule');
            const stats = await this.db.getAll('statistics');
            
            // Update stats cards
            const totalTasks = tasks.length;
            const completedTasks = tasks.filter(t => t.completed).length;
            
            const today = new Date().toISOString().split('T')[0];
            const todayStats = stats.filter(s => s.date === today);
            const todayStudyTime = todayStats
                .filter(s => s.type === 'pomodoro')
                .reduce((sum, s) => sum + (s.duration || 0), 0);
            
            // Calculate streak
            const streak = this.calculateStreak(stats);
            
            this.animateNumber('totalTasks', totalTasks);
            this.animateNumber('completedTasks', completedTasks);
            document.getElementById('studyTime').textContent = `${Math.floor(todayStudyTime / 60)}h ${todayStudyTime % 60}m`;
            this.animateNumber('streak', streak);
            
            // Today's tasks
            const todayTasks = tasks
                .filter(t => t.dueDate === today && !t.completed)
                .slice(0, 5);
            this.displayTodayTasks(todayTasks);
            
            // Upcoming schedule
            const upcomingSchedules = schedules
                .filter(s => {
                    const sessionDate = new Date(s.date + 'T' + s.time);
                    return sessionDate >= new Date();
                })
                .sort((a, b) => {
                    const dateA = new Date(a.date + 'T' + a.time);
                    const dateB = new Date(b.date + 'T' + b.time);
                    return dateA - dateB;
                })
                .slice(0, 5);
            this.displayUpcomingSchedule(upcomingSchedules);
        } catch (error) {
            console.error('Error loading dashboard:', error);
        }
    }

    displayTodayTasks(tasks) {
        const container = document.getElementById('todayTasks');
        if (tasks.length === 0) {
            container.innerHTML = '<p class="empty-state">No tasks for today. Add some tasks to get started!</p>';
            return;
        }
        
        container.innerHTML = tasks.map(task => `
            <div class="task-item" style="padding: 1rem;">
                <div class="task-content">
                    <div class="task-title">${this.escapeHtml(task.title)}</div>
                    <div class="task-meta">
                        <span><i class='bx bx-book'></i> ${this.escapeHtml(task.subject)}</span>
                        <span class="task-priority ${task.priority}">${task.priority}</span>
                    </div>
                </div>
            </div>
        `).join('');
    }

    displayUpcomingSchedule(schedules) {
        const container = document.getElementById('upcomingSchedule');
        if (schedules.length === 0) {
            container.innerHTML = '<p class="empty-state">No upcoming schedule items.</p>';
            return;
        }
        
        container.innerHTML = schedules.map(session => `
            <div class="session-item" style="padding: 1rem;">
                <div class="session-info">
                    <h4>${this.escapeHtml(session.subject)}</h4>
                    <p>
                        <i class='bx bx-calendar'></i> ${this.formatDate(session.date)} 
                        <i class='bx bx-time'></i> ${this.formatTime(session.time)}
                    </p>
                </div>
            </div>
        `).join('');
    }

    calculateStreak(stats) {
        const dates = [...new Set(stats.map(s => s.date))].sort().reverse();
        let streak = 0;
        const today = new Date().toISOString().split('T')[0];
        let currentDate = new Date(today);
        
        for (let i = 0; i < dates.length; i++) {
            const dateStr = currentDate.toISOString().split('T')[0];
            if (dates.includes(dateStr)) {
                streak++;
                currentDate.setDate(currentDate.getDate() - 1);
            } else {
                break;
            }
        }
        
        return streak;
    }

    // ===== Statistics =====
    async loadStatistics() {
        try {
            const stats = await this.db.getAll('statistics');
            const tasks = await this.db.getAll('tasks');
            
            // Calculate weekly and monthly stats
            const now = new Date();
            const weekStart = new Date(now.setDate(now.getDate() - now.getDay()));
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            
            const weekStats = stats.filter(s => new Date(s.date) >= weekStart);
            const monthStats = stats.filter(s => new Date(s.date) >= monthStart);
            
            const weekStudyHours = weekStats
                .filter(s => s.type === 'pomodoro')
                .reduce((sum, s) => sum + (s.duration || 0), 0) / 60;
            const weekTasksCompleted = tasks.filter(t => {
                if (!t.completed || !t.completedAt) return false;
                return new Date(t.completedAt) >= weekStart;
            }).length;
            const weekPomodoros = weekStats.filter(s => s.type === 'pomodoro').length;
            
            const monthStudyHours = monthStats
                .filter(s => s.type === 'pomodoro')
                .reduce((sum, s) => sum + (s.duration || 0), 0) / 60;
            const monthTasksCompleted = tasks.filter(t => {
                if (!t.completed || !t.completedAt) return false;
                return new Date(t.completedAt) >= monthStart;
            }).length;
            const monthPomodoros = monthStats.filter(s => s.type === 'pomodoro').length;
            
            document.getElementById('weekStudyHours').textContent = `${weekStudyHours.toFixed(1)}h`;
            document.getElementById('weekTasksCompleted').textContent = weekTasksCompleted;
            document.getElementById('weekPomodoros').textContent = weekPomodoros;
            
            document.getElementById('monthStudyHours').textContent = `${monthStudyHours.toFixed(1)}h`;
            document.getElementById('monthTasksCompleted').textContent = monthTasksCompleted;
            document.getElementById('monthPomodoros').textContent = monthPomodoros;
            
            // Render charts
            this.renderSubjectChart(stats);
            this.renderWeeklyChart(stats);
            this.loadAchievements(stats, tasks);
        } catch (error) {
            console.error('Error loading statistics:', error);
        }
    }

    renderSubjectChart(stats) {
        const canvas = document.getElementById('subjectChart');
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const subjectData = {};
        
        stats.filter(s => s.subject && s.type === 'pomodoro').forEach(s => {
            subjectData[s.subject] = (subjectData[s.subject] || 0) + (s.duration || 0);
        });
        
        const subjects = Object.keys(subjectData);
        const values = Object.values(subjectData);
        
        if (subjects.length === 0) {
            ctx.fillStyle = 'var(--text-muted)';
            ctx.font = '16px Poppins';
            ctx.textAlign = 'center';
            ctx.fillText('No data available', canvas.width / 2, canvas.height / 2);
            return;
        }
        
        canvas.width = canvas.offsetWidth;
        canvas.height = 300;
        
        const maxValue = Math.max(...values);
        const barWidth = canvas.width / subjects.length - 20;
        const barSpacing = 20;
        const chartHeight = canvas.height - 60;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        const colors = ['#667eea', '#764ba2', '#f093fb', '#f5576c', '#4facfe', '#43e97b'];
        
        subjects.forEach((subject, index) => {
            const barHeight = (values[index] / maxValue) * chartHeight;
            const x = index * (barWidth + barSpacing) + barSpacing;
            const y = canvas.height - barHeight - 40;
            
            ctx.fillStyle = colors[index % colors.length];
            ctx.fillRect(x, y, barWidth, barHeight);
            
            ctx.fillStyle = 'var(--text-primary)';
            ctx.font = '12px Poppins';
            ctx.textAlign = 'center';
            ctx.fillText(subject.substring(0, 10), x + barWidth / 2, canvas.height - 20);
            ctx.fillText(`${Math.round(values[index] / 60)}h`, x + barWidth / 2, y - 5);
        });
    }

    renderWeeklyChart(stats) {
        const canvas = document.getElementById('weeklyChart');
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const weekData = [0, 0, 0, 0, 0, 0, 0];
        
        const today = new Date();
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - today.getDay());
        
        stats.filter(s => {
            const date = new Date(s.date);
            return date >= weekStart && s.type === 'pomodoro';
        }).forEach(s => {
            const date = new Date(s.date);
            const dayIndex = date.getDay();
            weekData[dayIndex] += (s.duration || 0) / 60; // Convert to hours
        });
        
        canvas.width = canvas.offsetWidth;
        canvas.height = 300;
        
        const maxValue = Math.max(...weekData, 1);
        const barWidth = (canvas.width - 100) / 7;
        const chartHeight = canvas.height - 60;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        days.forEach((day, index) => {
            const barHeight = (weekData[index] / maxValue) * chartHeight;
            const x = 50 + index * barWidth;
            const y = canvas.height - barHeight - 40;
            
            ctx.fillStyle = '#667eea';
            ctx.fillRect(x, y, barWidth - 10, barHeight);
            
            ctx.fillStyle = 'var(--text-primary)';
            ctx.font = '12px Poppins';
            ctx.textAlign = 'center';
            ctx.fillText(day, x + barWidth / 2 - 5, canvas.height - 20);
            ctx.fillText(`${weekData[index].toFixed(1)}h`, x + barWidth / 2 - 5, y - 5);
        });
    }

    loadAchievements(stats, tasks) {
        const achievements = [
            { id: 'first_task', name: 'Getting Started', desc: 'Complete your first task', icon: 'bx-check-circle', unlocked: tasks.some(t => t.completed) },
            { id: 'pomodoro_master', name: 'Pomodoro Master', desc: 'Complete 10 pomodoros', icon: 'bx-timer', unlocked: stats.filter(s => s.type === 'pomodoro').length >= 10 },
            { id: 'week_warrior', name: 'Week Warrior', desc: 'Study 20 hours in a week', icon: 'bx-calendar', unlocked: this.getWeeklyHours(stats) >= 20 },
            { id: 'task_crusher', name: 'Task Crusher', desc: 'Complete 50 tasks', icon: 'bx-task', unlocked: tasks.filter(t => t.completed).length >= 50 },
            { id: 'streak_king', name: 'Streak King', desc: 'Maintain a 7-day streak', icon: 'bx-trending-up', unlocked: this.calculateStreak(stats) >= 7 },
            { id: 'note_taker', name: 'Note Taker', desc: 'Create 10 notes', icon: 'bx-note', unlocked: false } // Will be updated when notes are loaded
        ];
        
        // Update note taker achievement
        this.db.getAll('notes').then(notes => {
            achievements[5].unlocked = notes.length >= 10;
            this.displayAchievements(achievements);
        }).catch(() => {
            this.displayAchievements(achievements);
        });
    }

    getWeeklyHours(stats) {
        const now = new Date();
        const weekStart = new Date(now.setDate(now.getDate() - now.getDay()));
        return stats
            .filter(s => new Date(s.date) >= weekStart && s.type === 'pomodoro')
            .reduce((sum, s) => sum + (s.duration || 0), 0) / 60;
    }

    displayAchievements(achievements) {
        const container = document.getElementById('achievementsList');
        container.innerHTML = achievements.map(ach => `
            <div class="achievement-item ${ach.unlocked ? 'unlocked' : ''}">
                <div class="achievement-icon">
                    <i class='bx ${ach.icon}'></i>
                </div>
                <div class="achievement-name">${ach.name}</div>
                <div class="achievement-desc">${ach.desc}</div>
            </div>
        `).join('');
    }

    // ===== Utility Functions =====
    formatDate(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    formatTime(timeString) {
        if (!timeString) return '';
        const [hours, minutes] = timeString.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour % 12 || 12;
        return `${displayHour}:${minutes} ${ampm}`;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showToast(message, type = 'info') {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = `toast ${type} show`;
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // ===== Number Animation =====
    animateNumber(elementId, targetValue) {
        const element = document.getElementById(elementId);
        if (!element) return;
        
        const currentValue = parseInt(element.textContent) || 0;
        const duration = 1000;
        const steps = 30;
        const stepValue = (targetValue - currentValue) / steps;
        const stepDuration = duration / steps;
        let currentStep = 0;
        
        const timer = setInterval(() => {
            currentStep++;
            const newValue = Math.round(currentValue + (stepValue * currentStep));
            
            if (currentStep >= steps || (stepValue > 0 && newValue >= targetValue) || (stepValue < 0 && newValue <= targetValue)) {
                element.textContent = targetValue;
                clearInterval(timer);
            } else {
                element.textContent = newValue;
            }
        }, stepDuration);
    }

    // ===== Motivational Thoughts =====
    startMotivationalThoughts() {
        // Show first thought immediately
        this.displayThought(0);
        
        // Change thought every 8 seconds
        this.thoughtInterval = setInterval(() => {
            this.currentThoughtIndex = (this.currentThoughtIndex + 1) % this.motivationalThoughts.length;
            this.displayThought(this.currentThoughtIndex);
        }, 8000);
    }

    displayThought(index) {
        const thoughtText = document.getElementById('thoughtText');
        const dots = document.querySelectorAll('.dot');
        
        if (!thoughtText) return;
        
        // Fade out
        thoughtText.style.opacity = '0';
        thoughtText.style.transform = 'translateY(10px)';
        
        setTimeout(() => {
            // Change text
            thoughtText.textContent = this.motivationalThoughts[index];
            
            // Update active dot
            dots.forEach((dot, i) => {
                dot.classList.toggle('active', i === (index % 3));
            });
            
            // Fade in
            setTimeout(() => {
                thoughtText.style.transition = 'all 0.5s ease';
                thoughtText.style.opacity = '1';
                thoughtText.style.transform = 'translateY(0)';
            }, 50);
        }, 300);
    }

    stopMotivationalThoughts() {
        if (this.thoughtInterval) {
            clearInterval(this.thoughtInterval);
            this.thoughtInterval = null;
        }
    }
}

// ===== Initialize Application =====
let app;
document.addEventListener('DOMContentLoaded', async () => {
    app = new StudyPlanner();
    await app.init();
    
    // Load notes when notes section is accessed
    document.querySelector('[data-section="notes"]').addEventListener('click', () => {
        setTimeout(() => app.loadNotes(), 100);
    });
    
    // Update timer stats on load
    app.updateTimerStats();
});
