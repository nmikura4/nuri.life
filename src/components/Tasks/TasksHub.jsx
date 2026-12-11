import { useSearchParams } from 'react-router-dom';
import TasksBoardView from './TasksBoardView';
import AllTasksView from '../AllTasks/AllTasksView';

/** Переключатель вида страницы задач: свои задачи сайта / задачи проектов (Veyvo, nuri.life, Yuvam) из файлов на компьютере */
export const TasksViewSwitch = ({ view, onChange }) => (
  <div className="tb-theme tb-views" role="tablist" aria-label="Which tasks">
    <button type="button" role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => onChange('mine')}>Mine</button>
    <button type="button" role="tab" aria-selected={view === 'projects'} className={view === 'projects' ? 'on' : ''} onClick={() => onChange('projects')}>Projects</button>
  </div>
);

/** Страница /tasks: вид хранится в адресе (?view=projects), чтобы ссылка и «назад» в браузере открывали тот же вид */
const TasksHub = ({ user, ...boardProps }) => {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'projects' ? 'projects' : 'mine';
  const onChange = (v) => setParams(v === 'projects' ? { view: 'projects' } : {}, { replace: true });
  const viewSwitch = <TasksViewSwitch view={view} onChange={onChange} />;
  return view === 'projects'
    ? <AllTasksView user={user} viewSwitch={viewSwitch} />
    : <TasksBoardView {...boardProps} viewSwitch={viewSwitch} />;
};

export default TasksHub;
