import WelcomeCard from './WelcomeCard';
import TaskList from './TaskList';

/** Прежняя страница задач (/tasks/classic): шапка и список, без виджетов и без переключения на Kanban. */
const ClassicTasksPage = ({ welcomeProps, taskListProps }) => (
  <div className="main-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
    <WelcomeCard {...welcomeProps} viewMode={'list'} setViewMode={null} />
    <TaskList {...taskListProps} />
  </div>
);

export default ClassicTasksPage;
