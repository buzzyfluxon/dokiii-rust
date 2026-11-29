import { useEffect } from 'react';
import { create } from 'zustand';

interface TimeState {
  seconds: number;
  hourAngle: number;
  minuteAngle: number;
  secondAngle: number;
  minuteKey: string;
  timeString: string;
  dateString: string;
  minuteDate: Date;
}

const buildInitial = (): TimeState => {
  const now = new Date();
  const sec = now.getSeconds();
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const minuteKey = `${h}:${m}`;

  let dateString = '';
  try {
    dateString = new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(now);
  } catch {
    dateString = `${now.getMonth() + 1}/${now.getDate()}`;
  }

  return {
    seconds: sec,
    hourAngle: hr * 30,
    minuteAngle: min * 6,
    secondAngle: sec * 6,
    minuteKey,
    timeString: minuteKey,
    dateString,
    minuteDate: now,
  };
};

export const useTimeStore = create<TimeState>(() => buildInitial());

let prevMinKey = '';
let tickerId: ReturnType<typeof setTimeout> | null = null;
let secondConsumers = 0;

const tick = () => {
  const now = new Date();
  const sec = now.getSeconds();
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const minuteKey = `${h}:${m}`;

  const partial: Partial<TimeState> = {
    seconds: sec,
    hourAngle: hr * 30,
    minuteAngle: min * 6,
    secondAngle: sec * 6,
  };

  if (minuteKey !== prevMinKey) {
    prevMinKey = minuteKey;
    partial.minuteKey = minuteKey;
    partial.timeString = minuteKey;
    partial.minuteDate = now;
    try {
      partial.dateString = new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(now);
    } catch {
      partial.dateString = `${now.getMonth() + 1}/${now.getDate()}`;
    }
  }

  useTimeStore.setState(partial);
};

// One tick per second only while something on screen shows seconds (a clock face or a seconds label).
// Otherwise the clock wakes up once a minute, which is all the dock and widgets need.
const scheduleNext = () => {
  if (tickerId !== null) clearTimeout(tickerId);
  const now = Date.now();
  const delay =
    secondConsumers > 0 ? 1000 - (now % 1000) + 5 : 60000 - (now % 60000) + 50;
  tickerId = setTimeout(() => {
    tick();
    scheduleNext();
  }, delay);
};

const ensureTicker = () => {
  if (tickerId !== null) return;
  const initial = buildInitial();
  prevMinKey = initial.minuteKey;
  scheduleNext();
};

/** Call from any component that shows seconds. */
export const useSecondsConsumer = (active: boolean = true) => {
  useEffect(() => {
    if (!active) return;
    secondConsumers++;
    if (secondConsumers === 1) {
      tick();
      scheduleNext();
    }
    return () => {
      secondConsumers--;
      if (secondConsumers === 0) scheduleNext();
    };
  }, [active]);
};

ensureTicker();

export const useClockAngles = () => {
  ensureTicker();
  useSecondsConsumer();
  const hour = useTimeStore((s) => s.hourAngle);
  const minute = useTimeStore((s) => s.minuteAngle);
  const second = useTimeStore((s) => s.secondAngle);
  return { hour, minute, second };
};

export const useSecondTick = () => {
  ensureTicker();
  useSecondsConsumer();
  const hour = useTimeStore((s) => s.hourAngle);
  const minute = useTimeStore((s) => s.minuteAngle);
  const second = useTimeStore((s) => s.secondAngle);
  const timeString = useTimeStore((s) => s.timeString);
  const dateString = useTimeStore((s) => s.dateString);
  return {
    angles: { hour, minute, second },
    timeString,
    dateString,
  };
};

export const useMinuteTick = () => {
  ensureTicker();
  const timeString = useTimeStore((s) => s.timeString);
  const dateString = useTimeStore((s) => s.dateString);
  const now = useTimeStore((s) => s.minuteDate);

  return {
    timeString,
    dateString,
    now,
  };
};
