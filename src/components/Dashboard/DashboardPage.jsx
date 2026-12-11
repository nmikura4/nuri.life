import WelcomeCard from './WelcomeCard';
import TaskList from './TaskList';
import { ProgressWidget, MiniCalendarWidget, WeeklyCalendarWidget, PomodoroWidget } from './Widgets';
import KanbanView from '../Kanban/KanbanView';

/**
 * Главная страница («/»): шапка с поиском и сортировкой, затем список задач с виджетами справа или доска Kanban.
 * welcomeProps и taskListProps общие с прежней страницей задач (ClassicTasksPage).
 */
const DashboardPage = ({
  welcomeProps, taskListProps, viewMode, setViewMode,
  tasks, filteredTasks, setTasks, statuses,
  selectedDate, onSelectDate, calendarType, setCalendarType,
  onStatusChange, onReorderTasks, onEditTask, onAddTaskWithStatus,
}) => (
  <div className="main-content dashboard-page" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
    <WelcomeCard {...welcomeProps} viewMode={viewMode} setViewMode={setViewMode} />

    {viewMode === 'list' ? (
      <div className="dashboard-grid">
        <TaskList {...taskListProps} />
        <div className="dashboard-right-col">
          <div className="calendar-widget-container">
            {calendarType === 'weekly' ? (
              <WeeklyCalendarWidget tasks={tasks} statuses={statuses} selectedDate={selectedDate} onSelectDate={onSelectDate} onToggleCalendar={() => setCalendarType('mini')} />
            ) : (
              <MiniCalendarWidget tasks={tasks} statuses={statuses} selectedDate={selectedDate} onSelectDate={onSelectDate} onToggleCalendar={() => setCalendarType('weekly')} />
            )}
          </div>
          <div className="progress-widget-container">
            <ProgressWidget tasks={tasks} statuses={statuses} />
          </div>
          <div className="pomodoro-widget-container">
            <PomodoroWidget />
          </div>
        </div>
      </div>
    ) : (
      <KanbanView 
        tasks={filteredTasks} 
        setTasks={setTasks} 
        onStatusChange={onStatusChange} 
        onReorderTasks={onReorderTasks}
        onEditTask={onEditTask} 
        onAddTaskWithStatus={onAddTaskWithStatus}
        statuses={statuses} 
      />
    )}
  </div>
);

export default DashboardPage;
