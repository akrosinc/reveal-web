import { SITE_BOUNDARY_LEVEL, SITE_POINT_LEVEL } from '../constants';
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

const SITE_LEVELS_BELOW_CATCHMENT = [SITE_BOUNDARY_LEVEL, SITE_POINT_LEVEL];

// The level and every level below it. The plan hierarchy's node order ends at the catchment; sites and their points hang
// below it, so they are added after it.
export const getLevelsAtOrBelow = (level: string, nodeOrder: string[]): string[] => {
  const current = level.trim().toLowerCase();
  const order = [
    ...nodeOrder.map(name => name.trim().toLowerCase()).filter(name => !SITE_LEVELS_BELOW_CATCHMENT.includes(name)),
    ...SITE_LEVELS_BELOW_CATCHMENT
  ];
  const index = order.indexOf(current);
  return index === -1 ? [current] : order.slice(index);
};

// The actions a team can be assigned for at a level: those that can exist there as an activity or on any level below it.
// Without a config nothing narrows the list, so every action is offered.
export const getAssignableActions = (
  actions: Action[],
  level: string,
  nodeOrder: string[],
  config?: ActivityLevelConfig
): Action[] => {
  if (!config) return actions;
  const levels = getLevelsAtOrBelow(level, nodeOrder);
  return actions.filter(action => {
    const allowed = getAllowedLevels(action, config);
    return !!allowed && (allowed.includes(ANY_LEVEL) || levels.some(item => allowed.includes(item)));
  });
};
