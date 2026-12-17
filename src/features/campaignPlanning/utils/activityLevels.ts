import { SITE_BOUNDARY_LEVEL } from '../constants';
import { Action, ActivityLevelConfig } from '../providers/types';

const ANY_LEVEL = '*';

// The level names the config allows for an action; undefined when the action is not listed. The config is keyed by the
// full action title: titles come from a fixed server enum (ActionTitleEnum), so they are the same on every instance
// while the action identifiers are not.
const getAllowedLevels = (action: Action, config: ActivityLevelConfig): string[] | undefined => {
  const levels = config[action.title.trim()];
  return levels?.map(level => level.trim().toLowerCase());
};

// Whether the action can be added as an activity at the level. Without a config every action stays site only
// (how the panel worked before levels were configurable); with one, an action that is not listed is not allowed.
export const isActionAllowedAtLevel = (action: Action, level: string, config?: ActivityLevelConfig): boolean => {
  if (!config) return level.toLowerCase() === SITE_BOUNDARY_LEVEL;
  const allowed = getAllowedLevels(action, config);
  return !!allowed && (allowed.includes(ANY_LEVEL) || allowed.includes(level.toLowerCase()));
};

export const getAllowedActions = (actions: Action[], level: string, config?: ActivityLevelConfig): Action[] =>
  actions.filter(action => isActionAllowedAtLevel(action, level, config));
