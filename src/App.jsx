import { Fragment, useEffect, useState, useMemo, useSyncExternalStore, Suspense } from 'react';
import { filterAndSortTasks } from './utils/taskFilters';
import { auth } from './firebase';
import { signOut } from 'firebase/auth';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import safeStorage from './utils/safeStorage';
import { clearAccountStorage } from './utils/accountStorage';
import { useUserData } from './hooks/useUserData';
import { useDataActions } from './hooks/useDataActions';
import { lazyChunk, preloadChunks } from './utils/loadChunk';

import AuthView from './components/Auth/AuthView';
import NoAccessView from './components/Auth/NoAccessView';
import { AccessContext } from './context/AccessContext';
import { canView, homePath } from './utils/access';
import Sidebar from './components/Sidebar';
import LifeDashboard from './components/Dashboard/LifeDashboard';
import TaskModal from './components/Dashboard/TaskModal';
import { AIAssistantProvider } from './context/AIAssistantContext';
import AIChatPopupButton from './components/AI/AIChatPopupButton';
import ThemeSwitch from './components/UI/ThemeSwitch';
import { getLanguage, setLanguage, subscribeLanguage, tr } from './i18n';

const DashboardPage = lazyChunk('DashboardPage', () => import('./components/Dashboard/DashboardPage'));
const ClassicTasksPage = lazyChunk('ClassicTasksPage', () => import('./components/Dashboard/ClassicTasksPage'));
const CalendarView = lazyChunk('CalendarView', () => import('./components/Dashboard/CalendarView'));
const SettingsView = lazyChunk('SettingsView', () => import('./components/Settings/SettingsView'));
const FinancesView = lazyChunk('FinancesView', () => import('./components/Finances/FinancesView'));
const TasksHub = lazyChunk('TasksHub', () => import('./components/Tasks/TasksHub'));
const DecisionsView = lazyChunk('DecisionsView', () => import('./components/Decisions/DecisionsView'));
const NotesView = lazyChunk('NotesView', () => import('./components/Notes/NotesView'));
const DayView = lazyChunk('DayView', () => import('./components/Day/DayView'));
const HabitsView = lazyChunk('HabitsView', () => import('./components/Habits/HabitsView'));
const AICoachView = lazyChunk('AICoachView', () => import('./components/AI/AICoachView'));
const NoteModal = lazyChunk('NoteModal', () => import('./components/Notes/NoteModal'));

function App() {
  // Смена языка перерисовывает страницы целиком (key ниже): часть подписей посчитана заранее
  const language = useSyncExternalStore(subscribeLanguage, getLanguage);
  const data = useUserData();
  const {
    user, authLoading, noAccess, tasks, setTasks, tasksLoaded, notes, projects, priorities, statuses, theme, look, avatarUrl,
    geminiApiKey, setGeminiApiKey, calendarStartHour, setCalendarStartHour, calendarEndHour, setCalendarEndHour,
    dashboard, syncSettings,
  } = data;
  const actions = useDataActions(data);

  const signedIn = !!user;
  useEffect(() => (signedIn ? preloadChunks() : undefined), [signedIn]);

  // UI State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [initialTaskStatus, setInitialTaskStatus] = useState('');
  const [initialTaskDeadline, setInitialTaskDeadline] = useState('');
  const [initialTaskStartTime, setInitialTaskStartTime] = useState('');
  const [initialTaskDeadlineTime, setInitialTaskDeadlineTime] = useState('');
  const [editingTask, setEditingTask] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'kanban'
  const [sortBy, setSortBy] = useState('created_desc');
  const [showDone, setShowDone] = useState(false);
  const [calendarType, setCalendarType] = useState('weekly');
  const [isAIChatOpen, setIsAIChatOpen] = useState(false);
  const [isSidebarMenuOpen, setIsSidebarMenuOpen] = useState(false);

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [topModal, setTopModal] = useState(null);

  const location = useLocation();

  const handleThemeChange = (newTheme, options) => {
    syncSettings({ theme: newTheme }, options);
  };

  // Новая задача: пустая или с заранее заданным статусом / сроком (из Kanban и календаря)
  const openNewTask = ({ status = '', deadline = '', startTime = '', deadlineTime = '' } = {}) => {
    setEditingTask(null);
    setInitialTaskStatus(status);
    setInitialTaskDeadline(deadline);
    setInitialTaskStartTime(startTime);
    setInitialTaskDeadlineTime(deadlineTime);
    setIsModalOpen(true);
    setTopModal('task');
  };
  const handleOpenNewTask = () => openNewTask();
  const handleOpenNewTaskWithStatus = (status) => openNewTask({ status });
  const handleOpenNewTaskWithDeadline = (dateStr, startTime = '', deadlineTime = '') =>
    openNewTask({ deadline: dateStr, startTime, deadlineTime });

  const openTaskForEdit = (t) => { setEditingTask(t); setIsModalOpen(true); setTopModal('task'); };
  const openQuickTask = (task) => openTaskForEdit(tasks.find(t => t.id === task.id) || task);
  const openNoteForEdit = (n) => { setEditingNote(n); setIsNoteModalOpen(true); setTopModal('note'); };

  const handleSelectDate = (date) => {
    setSelectedDate(date);
    if (date && sortBy === 'overdue') {
      setSortBy('created_desc');
    }
  };

  // Filtering & Sorting
  const filteredTasks = useMemo(() => filterAndSortTasks(tasks, {
    hideDone: !showDone && !(location.pathname === '/home/classic' && viewMode === 'kanban'),
    statuses, selectedDate, sortBy, searchQuery,
  }), [tasks, searchQuery, selectedDate, showDone, sortBy, location.pathname, viewMode, statuses]);

  // Выход: после signOut страница загружается заново, чтобы в памяти вкладки не осталось данных,
  // открытых форм и ключа AI прошлого аккаунта (аудит F04, F11)
  const handleLogout = async () => {
    await signOut(auth);
    clearAccountStorage();
    window.location.assign('/');
  };

  if (authLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--text-primary)' }}>{tr('Loading...')}</div>;
  }

  if (!user) {
    return (
      noAccess ? <NoAccessView onLogout={handleLogout} /> : <AuthView />
    );
  }

  const isOwner = !user.guest; // приглашённому (N75) - только открытые разделы: без главной, настроек, AI и задач проектов

  // Общие для главной и прежней страницы задач
  const welcomeProps = {
    user,
    onAddTask: handleOpenNewTask,
    tasksCount: tasks.filter(t => t.status !== (statuses.length > 0 ? statuses[statuses.length - 1] : 'done')).length,
    allTasks: tasks,
    statuses,
    searchQuery, setSearchQuery,
    theme, look, onThemeChange: handleThemeChange,
    sortBy, setSortBy,
    showDone, setShowDone,
  };
  const taskListProps = {
    tasks: filteredTasks,
    onEditTask: openTaskForEdit,
    onToggleStatus: actions.handleToggleTaskStatus,
    showDone, setShowDone,
    sortBy, setSortBy,
    statuses,
    onClearDate: () => setSelectedDate(null),
  };

  return (
    <AccessContext.Provider value={user}>
    <AIAssistantProvider key={user?.uid || 'signed-out'} apiKey={geminiApiKey} user={isOwner ? user : null} onSaveTask={actions.handleSaveTask} onSaveNote={actions.handleSaveNote}>
      <Fragment key={language}>
      <div className="app-container">
        {look === 'new' && <ThemeSwitch theme={theme} onThemeChange={handleThemeChange} variant="corner" />}
        <Sidebar user={user} theme={theme} onThemeChange={handleThemeChange} avatarUrl={avatarUrl} onLogout={handleLogout} onMenuToggle={setIsSidebarMenuOpen} />

        <div className="app-content">

          <Suspense fallback={<div className="route-loading" role="status" aria-label={tr('Loading…')} />}>
          <Routes>
            {/* Главная-дашборд (N59). Чтобы вернуть прежнюю, поменяйте местами path="/" и path="/home/classic". */}
            {isOwner && <Route path="/" element={
              <LifeDashboard
                user={user}
                tasks={tasks}
                notes={notes}
                projects={projects}
                statuses={statuses}
                dashboard={dashboard}
                theme={theme}
                look={look}
                onThemeChange={handleThemeChange}
                onToggleTask={actions.handleToggleTaskStatus}
                onEditTask={openTaskForEdit}
                onAddTask={handleOpenNewTask}
                onSaveTask={actions.handleSaveTask}
                onOpenQuickTask={openQuickTask}
                onAddNote={() => openNoteForEdit({ type: 'text' })}
                onEditNote={openNoteForEdit}
              />
            } />}

            {isOwner && <Route path="/day" element={<DayView key={user.uid} uid={user.uid} tasks={tasksLoaded ? tasks : null} statuses={statuses} currency={dashboard?.currency} />} />}

            {/* Прежняя главная */}
            {isOwner && <Route path="/home/classic" element={
              <DashboardPage
                welcomeProps={welcomeProps}
                taskListProps={taskListProps}
                viewMode={viewMode}
                setViewMode={setViewMode}
                tasks={tasks}
                filteredTasks={filteredTasks}
                setTasks={setTasks}
                statuses={statuses}
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                calendarType={calendarType}
                setCalendarType={setCalendarType}
                onStatusChange={actions.updateTaskStatus}
                onReorderTasks={actions.handleReorderTasks}
                onEditTask={openTaskForEdit}
                onAddTaskWithStatus={handleOpenNewTaskWithStatus}
              />
            } />}

            {/* Новый вид задач. Чтобы вернуть прежний, поменяйте местами path="/tasks" и path="/tasks/classic". */}
            {canView(user, 'tasks') && <Route path="/tasks" element={
              <TasksHub
                user={user}
                tasks={tasks}
                statuses={statuses}
                priorities={priorities}
                projects={projects}
                theme={theme}
                look={look}
                onThemeChange={handleThemeChange}
                onEditTask={openTaskForEdit}
                onToggleStatus={actions.handleToggleTaskStatus}
                onAddTask={handleOpenNewTask}
                onSaveTask={actions.handleSaveTask}
                onOpenQuickTask={openQuickTask}
              />
            } />}

            {isOwner && <Route path="/decisions" element={<DecisionsView user={user} />} />}

            {/* Прежняя страница задач — сохранена без изменений */}
            {isOwner && <Route path="/tasks/classic" element={
              <ClassicTasksPage welcomeProps={welcomeProps} taskListProps={taskListProps} />
            } />}

            {isOwner && <Route path="/settings" element={
              <SettingsView
                user={user}
                projects={projects} setProjects={(arr) => syncSettings({ projects: arr })} onRenameProject={actions.handleRenameProject} onDeleteProject={actions.handleDeleteProject}
                priorities={priorities} setPriorities={(arr) => syncSettings({ priorities: arr })} onRenamePriority={actions.handleRenamePriority} onDeletePriority={actions.handleDeletePriority}
                statuses={statuses} setStatuses={(arr) => syncSettings({ statuses: arr })} onRenameStatus={actions.handleRenameStatus} onDeleteStatus={actions.handleDeleteStatus}
                avatarUrl={avatarUrl} setAvatarUrl={(url) => syncSettings({ avatarUrl: url })}
                geminiApiKey={geminiApiKey} setGeminiApiKey={(k) => { setGeminiApiKey(k); syncSettings({ geminiApiKey: k }); }}
                calendarStartHour={calendarStartHour} setCalendarStartHour={(sh) => { setCalendarStartHour(sh); safeStorage.setItem('nuri_cal_start_hour', sh); syncSettings({ calendarStartHour: sh }); }}
                look={look} onLookChange={(value) => syncSettings({ look: value })}
                onLanguageChange={(lang) => { setLanguage(lang); syncSettings({ language: lang }); }}
                calendarEndHour={calendarEndHour} setCalendarEndHour={(eh) => { setCalendarEndHour(eh); safeStorage.setItem('nuri_cal_end_hour', eh); syncSettings({ calendarEndHour: eh }); }}
                dashboard={dashboard} onSaveDashboard={syncSettings}
              />
            } />}

            {canView(user, 'finances') && <Route path="/finances" element={<FinancesView user={user} />} />}
            {canView(user, 'tasks') && <Route path="/calendar" element={
              <CalendarView
                tasks={tasks}
                statuses={statuses}
                onEditTask={openTaskForEdit}
                onAddTask={handleOpenNewTaskWithDeadline}
                onRescheduleTask={actions.handleRescheduleTask}
                startHour={calendarStartHour}
                endHour={calendarEndHour}
              />
            } />}
            {canView(user, 'notes') && <Route path="/notes" element={<NotesView user={user} notes={notes} onOpenTask={handleOpenNewTask} tasks={tasks} onSaveNote={actions.handleSaveNote} onDeleteNote={actions.handleDeleteNote} onAddNote={(type = 'text') => openNoteForEdit({ type })} onEditNote={openNoteForEdit} />} />}
            {canView(user, 'habits') && <Route path="/habits" element={<HabitsView user={user} />} />}
            {isOwner && <Route path="/ai" element={<AICoachView />} />}
            {isOwner && <Route path="/all-tasks" element={<Navigate to="/tasks?view=projects" replace />} />}

            <Route path="*" element={<Navigate to={homePath(user)} replace />} />
          </Routes>
          </Suspense>
        </div>

        {isOwner && <AIChatPopupButton
          isOpen={isAIChatOpen}
          onToggle={() => setIsAIChatOpen(!isAIChatOpen)}
          isSidebarMenuOpen={isSidebarMenuOpen}
        />}

      </div>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Global Modals */}
      <TaskModal
        isOpen={isModalOpen || !!editingTask}
        zIndex={topModal === 'task' ? 2000 : 1000}
        initialStatus={initialTaskStatus}
        initialDeadline={initialTaskDeadline}
        initialStartTime={initialTaskStartTime}
        initialDeadlineTime={initialTaskDeadlineTime}
        onClose={() => { setIsModalOpen(false); setEditingTask(null); setInitialTaskStatus(''); setInitialTaskDeadline(''); setInitialTaskStartTime(''); setInitialTaskDeadlineTime(''); }}
        onSave={actions.handleSaveTask}
        onDelete={actions.handleDeleteTask}
        task={editingTask}
        projects={projects}
        priorities={priorities}
        statuses={statuses}
        notes={notes}
        onOpenNote={(noteId) => {
          const n = notes.find(x => x.id === noteId);
          if (n) openNoteForEdit(n);
        }}
      />

      {(isNoteModalOpen || !!editingNote) && (
        <Suspense fallback={null}>
          <NoteModal
            isOpen={isNoteModalOpen || !!editingNote}
            zIndex={topModal === 'note' ? 2000 : 1000}
            onClose={() => { setIsNoteModalOpen(false); setEditingNote(null); }}
            onSave={actions.handleSaveNote}
            onDelete={actions.handleDeleteNote}
            note={editingNote}
            tasks={tasks}
            onOpenTask={(taskId) => {
              const t = tasks.find(x => x.id === taskId);
              if (t) openTaskForEdit(t);
            }}
          />
        </Suspense>
      )}
      </Fragment>
    </AIAssistantProvider>
    </AccessContext.Provider>
  );
}

export default App;
