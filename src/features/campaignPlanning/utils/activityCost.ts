import { Action, ActivityTaskCreation, TaskGenerationRecurrence } from '../providers/types';

// A translation lookup (react-i18next's t, wrapped to return a string)
export type Translate = (key: string) => string;

// Windows per month for the estimated monthly cost. Estimation constants (30 days, 4 weeks per month); same values as
// the server enum ActionTemplateConfig.TaskGenerationRecurrence. No recurrence: 1.
const WINDOWS_PER_MONTH: Record<TaskGenerationRecurrence, number> = { DAILY: 30, WEEKLY: 4, MONTHLY: 1 };

export const monthlyFactor = (recurrence?: TaskGenerationRecurrence): number =>
  recurrence ? WINDOWS_PER_MONTH[recurrence] : 1;

// Replaces {name} placeholders with the given values; unknown placeholders stay as they are. Plain text only.
export const fillPlaceholders = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match));

// The two counts of an activity, as the template configures them
export const countSettings = (activity: Action) => {
  const config = activity.actionTemplate?.actionTemplateConfig;
  return {
    // Captures per task: asked unless the template switches it off (then saved as 1)
    recaptureLimitEnabled: config?.recaptureLimitEnabled !== false,
    // Tasks per period: only when the template switches it on
    taskTargetEnabled: config?.taskTargetEnabled === true
  };
};

// Label of a count: the template's label for the user's language, then English, then the web's default
export const countLabel = (
  activity: Action,
  key: 'recaptureLimit' | 'taskTarget',
  language: string,
  fallback: string
): string => {
  const labels = activity.actionTemplate?.actionTemplateConfig?.countLabels ?? {};
  return labels[language]?.[key] ?? labels[language.split('-')[0]]?.[key] ?? labels.en?.[key] ?? fallback;
};

// Values shown in the confirmation of one activity
export interface ConfirmationValues {
  activity: Action;
  recaptureLimit: number;
  // Tasks per period, when the template has taskTargetEnabled
  taskTarget?: number;
  unitCost: number;
  calculatedCost: number;
  monthlyCost: number;
  preview?: ActivityTaskCreation;
}

// Server LocalDateTime (no zone, e.g. "2026-12-20T00:00:00") as a local date; the window end is exclusive, so the
// last day shown is the day before it
const formatDay = (value: string | undefined, language: string, isEnd: boolean): string => {
  if (!value) return '';
  const [datePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const date = new Date(year, month - 1, isEnd ? day - 1 : day);
  return date.toLocaleDateString(language, { weekday: 'short', day: 'numeric', month: 'short' });
};

const creationKey = (preview: ActivityTaskCreation | undefined): string => {
  if (!preview) return 'UNKNOWN';
  const recurring = !!preview.recurrence;
  switch (preview.outcome) {
    case 'WILL_CREATE':
    case 'CREATED':
      return recurring ? 'WILL_CREATE_RECURRING' : 'WILL_CREATE_ONCE';
    case 'ALREADY_EXISTS':
      return recurring ? 'ALREADY_EXISTS_RECURRING' : 'ALREADY_EXISTS_ONCE';
    case 'NOT_FOR_TRIGGER':
      if (preview.allowDeviceCreation && !preview.scheduleGeneration) return 'DEVICE';
      return preview.scheduleGeneration && recurring ? 'SCHEDULE_ONLY' : 'NONE';
    case 'PLAN_NOT_ACTIVE':
      return 'PLAN_NOT_ACTIVE';
    default:
      return 'NONE';
  }
};

const formatNumber = (value: number, language: string) =>
  value.toLocaleString(language, { maximumFractionDigits: 2 });

// The confirmation text of one activity: the template's text for the user's language (then English, then the web
// default) with the placeholders filled
export const confirmationText = (values: ConfirmationValues, t: Translate, language: string): string => {
  const config = values.activity.actionTemplate?.actionTemplateConfig;
  const recurrence = values.preview?.recurrence ?? config?.recurrence;
  const placeholders: Record<string, string> = {
    activity: values.activity.title,
    recurrence: t(`campaignPlanning.period.${recurrence ?? 'NONE'}`),
    windowStart: formatDay(values.preview?.windowStart, language, false),
    windowEnd: formatDay(values.preview?.windowEnd, language, true),
    recaptureLimit: String(values.recaptureLimit),
    taskTarget: values.taskTarget != null ? String(values.taskTarget) : '',
    unitCost: formatNumber(values.unitCost, language),
    calculatedCost: formatNumber(values.calculatedCost, language),
    monthlyCost: formatNumber(values.monthlyCost, language)
  };
  placeholders.creation = fillPlaceholders(
    t(`campaignPlanning.creation.${creationKey(values.preview)}`),
    placeholders
  );
  const templates = config?.confirmationTemplate ?? {};
  const defaultKey = config?.taskTargetEnabled ? 'campaignPlanning.confirmDefaultTarget' : 'campaignPlanning.confirmDefault';
  const template = templates[language] ?? templates[language.split('-')[0]] ?? templates.en ?? t(defaultKey);
  return fillPlaceholders(template, placeholders);
};
