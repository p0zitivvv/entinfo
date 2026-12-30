import type { KbLessonTopic, KbSectionDef } from './types.js';
import { SEC01_DEF, SEC01_TOPICS } from './sec01_computer_systems.js';
import { SEC02_DEF, SEC02_TOPICS } from './sec02_info_processes.js';
import { SEC03_DEF, SEC03_TOPICS } from './sec03_computational_thinking.js';
import { SEC04_DEF, SEC04_TOPICS } from './sec04_hw_sw.js';
import { SEC05_DEF, SEC05_TOPICS } from './sec05_info_systems.js';
import { SEC06_DEF, SEC06_TOPICS } from './sec06_info_objects.js';

export const ALL_SECTIONS: KbSectionDef[] = [
  SEC01_DEF,
  SEC02_DEF,
  SEC03_DEF,
  SEC04_DEF,
  SEC05_DEF,
  SEC06_DEF,
];

export const ALL_TOPICS: KbLessonTopic[] = [
  ...SEC01_TOPICS,
  ...SEC02_TOPICS,
  ...SEC03_TOPICS,
  ...SEC04_TOPICS,
  ...SEC05_TOPICS,
  ...SEC06_TOPICS,
];
