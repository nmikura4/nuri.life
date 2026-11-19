export const WORK_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;

// Состояние таймера и переходы между режимами — чистая функция, без побочных эффектов
export const pomodoroReducer = (state, action) => {
  switch (action.type) {
    case 'toggle':
      return { ...state, isRunning: !state.isRunning };
    case 'reset':
      return { ...state, isRunning: false, timeLeft: state.mode === 'work' ? WORK_SECONDS : BREAK_SECONDS };
    case 'tick': {
      if (!state.isRunning) return state;
      if (state.timeLeft > 1) return { ...state, timeLeft: state.timeLeft - 1 };
      // время вышло: после работы сразу начинается перерыв, после перерыва таймер останавливается
      return state.mode === 'work'
        ? { mode: 'break', timeLeft: BREAK_SECONDS, isRunning: true, finished: 'work', finishedCount: state.finishedCount + 1 }
        : { mode: 'work', timeLeft: WORK_SECONDS, isRunning: false, finished: 'break', finishedCount: state.finishedCount + 1 };
    }
    default:
      return state;
  }
};
