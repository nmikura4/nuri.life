import { useSearchParams } from 'react-router-dom';
import QuickTaskInput from './QuickTaskInput';
import TasksBoardView from './TasksBoardView';
import AllTasksView from '../AllTasks/AllTasksView';
import { tr } from '../../i18n';

/** Переключатель вида страницы задач: свои задачи сайта / задачи проектов (Veyvo, nuri.life, Yuvam) из файлов на компьютере */
export const TasksViewSwitch = ({ view, onChange }) => (
  <div className="tb-theme tb-views" role="tablist" aria-label={tr('Which tasks')}>
    <button type="button" role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => onChange('mine')}>{tr('Mine')}</button>
    <button type="button" role="tab" aria-selected={view === 'projects'} className={view === 'projects' ? 'on' : ''} onClick={() => onChange('projects')}>{tr('Projects')}</button>
    <button type="button" role="tab" aria-selected={view === 'today'} className={view === 'today' ? 'on' : ''} onClick={() => onChange('today')}>{tr('Today')}</button>
    <button type="button" role="tab" aria-selected={view === 'notes'} className={view === 'notes' ? 'on' : ''} onClick={() => onChange('notes')}>{tr('Notes')}</button>
  </div>
);

/** Страница /tasks: вид хранится в адресе (?view=projects, ?view=today, ?view=notes; без вида - Mine, N66), чтобы ссылка и «назад» в браузере открывали тот же вид */
const TasksHub = ({ user, onSaveTask, onOpenQuickTask, ...boardProps }) => {
  const [params, setParams] = useSearchParams();
  // по умолчанию свои задачи (N66, шеф 16.12; раньше был Today, Veyvo №942). Старая ссылка ?view=mine тоже работает
  const view = !user?.guest && ['projects', 'today', 'notes'].includes(params.get('view')) ? params.get('view') : 'mine';
  const onChange = (v) => setParams(v === 'mine' ? {} : { view: v }, { replace: true });
  const viewSwitch = user?.guest ? null : <TasksViewSwitch view={view} onChange={onChange} />;
  return (
    <>
      <QuickTaskInput statuses={boardProps.statuses} onSaveTask={onSaveTask} onOpenTask={onOpenQuickTask} />
      {view !== 'mine'
        ? <AllTasksView user={user} viewSwitch={viewSwitch} mode={view} />
        : <TasksBoardView {...boardProps} viewSwitch={viewSwitch} />}
    </>
  );
};

export default TasksHub;
