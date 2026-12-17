import { TAG_TOTAL_ACTIVITY_COST } from '../constants';
import { Action } from '../providers/types';

// The cost and count tags the actions' templates name, plus the total cost; asked for with the location data
// so a higher location returns the sums of what was set on the sites below it
export const getActivityTagNames = (actions: Action[]): string[] => {
  const tags = actions.flatMap(action => {
    const config = action.actionTemplate?.actionTemplateConfig;
    return [config?.costTag, config?.countTag, config?.recurrenceCountTag].filter((tag): tag is string => !!tag);
  });
  return Array.from(new Set([...tags, TAG_TOTAL_ACTIVITY_COST]));
};
