import { evaluate } from 'mathjs';
import { ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsChevronDown } from 'react-icons/bs';
import { toast } from 'react-toastify';
import {
  getCostsByInstanceAndLocation,
  getRecaptureLimitsByInstanceAndLocation,
  getTaskCountTargetsByInstanceAndLocation,
  previewActivityTaskCreation,
  saveActionLocationRecaptureLimit,
  saveCostByLocation,
  saveTaskCountTarget,
  setTagCount
} from '../../api';
import { TAG_TOTAL_ACTIVITY_COST } from '../../constants';
import { TRANSPORT_MODES } from '../../placeholderData';
import { Action, ActivityTaskCreation, CostContainer, CostVariable } from '../../providers/types';
import { countLabel, countSettings, monthlyFactor } from '../../utils/activityCost';
import ActivityConfirmDialog from './ActivityConfirmDialog';
import ActivityTotal from './ActivityTotal';
import styles from './RightPanel.module.css';

interface Props {
  activities: Action[];
  instanceId?: string;
  // The location the activities are captured against: a site or a higher level
  locationId: string;
  // Rendered under the activities with the estimated monthly cost of this location's own activities
  renderSummary: (ownTotal: number) => ReactNode;
}

// The cost variables defined on an action's template, in declaration order, keyed by formula token
const costVariables = (activity: Action): [string, CostVariable][] =>
  Object.entries(activity.actionTemplate?.actionTemplateConfig?.costContainer?.variables ?? {});

const initialValue = (variable: CostVariable): string => {
  const value = variable.value ?? variable.defaultValue;
  return value != null ? String(value) : '';
};

const isNumber = (value: string) => value.trim() !== '' && Number.isFinite(Number(value));

// Evaluate the template's cost formula (the unit cost of one occurrence, e.g. "a * b") with mathjs, passing the
// current token values as the scope. Returns undefined when the formula is missing or can't be resolved.
const computeUnitCost = (formula: string | undefined, tokenValues: Record<string, number>): number | undefined => {
  if (!formula) return undefined;
  try {
    const result = evaluate(formula, tokenValues);
    return typeof result === 'number' && Number.isFinite(result) ? result : undefined;
  } catch {
    return undefined;
  }
};

const ActivityTab = ({ activities, instanceId, locationId, renderSummary }: Props) => {
  const { t, i18n } = useTranslation();
  const language = i18n.language || 'en';
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Confirmation dialog before saving: open, and the server's preview of the task creation per activity
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [previews, setPreviews] = useState<Record<string, ActivityTaskCreation> | undefined>();
  // Transport/cost sections collapsed by id; expanded by default
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // Whole activity cards collapsed by id (only the title shows); expanded by default
  const [cardCollapsed, setCardCollapsed] = useState<Record<string, boolean>>({});
  // Selected transport mode per activity id; defaults to the first mode
  const [modeByActivity, setModeByActivity] = useState<Record<string, string>>({});
  // Edited cost values per activity id, keyed by the variable's token
  const [valuesByActivity, setValuesByActivity] = useState<Record<string, Record<string, string>>>({});
  // Manual unit cost override per activity id; cleared when a variable field changes so the formula value returns
  const [unitOverride, setUnitOverride] = useState<Record<string, string>>({});
  // Recapture limit per activity id (captures per task)
  const [captureByActivity, setCaptureByActivity] = useState<Record<string, string>>({});
  // Task target per activity id (tasks per period), for templates with taskTargetEnabled
  const [targetByActivity, setTargetByActivity] = useState<Record<string, string>>({});
  const setCapture = (id: string, value: string) => setCaptureByActivity(current => ({ ...current, [id]: value }));
  const setTarget = (id: string, value: string) => setTargetByActivity(current => ({ ...current, [id]: value }));
  const toggle = (id: string) => setCollapsed(current => ({ ...current, [id]: !current[id] }));
  const toggleCard = (id: string) => setCardCollapsed(current => ({ ...current, [id]: !current[id] }));

  // On entry (and when the instance/location changes), populate from the saved recapture limits, task targets and
  // costs. The sources are read independently and seed their own slice of state.
  useEffect(() => {
    if (!instanceId || !locationId) return;
    let isCurrent = true;

    getRecaptureLimitsByInstanceAndLocation(instanceId, locationId)
      .then(limits => {
        if (!isCurrent) return;
        const counts: Record<string, string> = {};
        limits.forEach(limit => {
          if (limit.actionIdentifier != null && limit.count != null) {
            counts[limit.actionIdentifier] = String(limit.count);
          }
        });
        setCaptureByActivity(counts);
      })
      .catch(err => isCurrent && toast.error(String(err)));

    getTaskCountTargetsByInstanceAndLocation(instanceId, locationId)
      .then(targets => {
        if (!isCurrent) return;
        const counts: Record<string, string> = {};
        targets.forEach(target => {
          if (target.actionIdentifier != null && target.count != null) {
            counts[target.actionIdentifier] = String(target.count);
          }
        });
        setTargetByActivity(counts);
      })
      .catch(err => isCurrent && toast.error(String(err)));

    getCostsByInstanceAndLocation(instanceId, locationId)
      .then(costs => {
        if (!isCurrent) return;
        const values: Record<string, Record<string, string>> = {};
        const units: Record<string, string> = {};
        costs.forEach(cost => {
          const actionId = cost.actionIdentifier;
          if (actionId == null) return;
          const variables = cost.costContainer?.variables ?? {};
          const tokenValues: Record<string, string> = {};
          Object.entries(variables).forEach(([token, variable]) => {
            if (variable.value != null) tokenValues[token] = String(variable.value);
          });
          if (Object.keys(tokenValues).length) values[actionId] = tokenValues;
          // Records saved before the unit cost existed have none; their unit cost is computed from the fields
          if (cost.costContainer?.unitCost != null) units[actionId] = String(cost.costContainer.unitCost);
        });
        setValuesByActivity(values);
        setUnitOverride(units);
      })
      .catch(err => isCurrent && toast.error(String(err)));

    return () => {
      isCurrent = false;
    };
  }, [instanceId, locationId]);
  const selectMode = (id: string, mode: string) => setModeByActivity(current => ({ ...current, [id]: mode }));
  const setValue = (id: string, token: string, value: string) => {
    setValuesByActivity(current => ({ ...current, [id]: { ...current[id], [token]: value } }));
    // Editing an upstream field recomputes the unit cost, discarding any manual override
    setUnitOverride(current => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  };
  const setUnitCost = (id: string, value: string) => setUnitOverride(current => ({ ...current, [id]: value }));

  if (!activities.length) {
    return (
      <div className={styles.activityScroll}>
        <div className={styles.emptyActivities}>{t('campaignPlanning.noActivitiesAdded')}</div>
        {renderSummary(0)}
      </div>
    );
  }

  // Resolve each activity's cost fields, unit cost, calculated cost (unit cost x captures per task x tasks per period,
  // a count switched off by the template counting as 1, Q009) and estimated monthly cost (x windows per month)
  const resolved = activities.map(activity => {
    const config = activity.actionTemplate?.actionTemplateConfig;
    const recurrence = config?.recurrence;
    const { recaptureLimitEnabled, taskTargetEnabled } = countSettings(activity);
    const variables = costVariables(activity);
    const edited = valuesByActivity[activity.identifier] ?? {};
    const formula = config?.costContainer?.formula;
    // A formula that is just one field: that field is the unit cost, so no separate unit cost row is shown
    const isSingleField = variables.length === 1 && formula?.trim() === variables[0][0];
    // A field contributes only when it holds a real number (empty stays empty, not 0)
    const rawValues = variables.map(([token, variable]): [string, string] => [
      token,
      edited[token] ?? initialValue(variable)
    ]);
    const allTokensFilled = rawValues.every(([, value]) => isNumber(value));
    const tokenValues = Object.fromEntries(rawValues.map(([token, value]): [string, number] => [token, Number(value)]));
    // Only compute once every referenced field has a value, so partial input can't resolve to 0
    const computed = allTokensFilled ? computeUnitCost(formula, tokenValues) : undefined;
    const unitValue =
      !isSingleField && activity.identifier in unitOverride
        ? unitOverride[activity.identifier]
        : computed != null
        ? String(computed)
        : '';
    // A recapture limit switched off is saved as 1 (each task closes after one capture)
    const capture = recaptureLimitEnabled ? captureByActivity[activity.identifier] ?? '' : '1';
    const target = taskTargetEnabled ? targetByActivity[activity.identifier] ?? '' : '';
    const captureFilled = isNumber(capture);
    const targetFilled = !taskTargetEnabled || isNumber(target);
    const unitFilled = isNumber(unitValue);
    const factor = monthlyFactor(recurrence);
    const unitCost = unitFilled ? Number(unitValue) : 0;
    const calculatedCost =
      unitFilled && captureFilled && targetFilled
        ? unitCost * Number(capture) * (taskTargetEnabled ? Number(target) : 1)
        : undefined;
    const monthlyCost = calculatedCost != null ? calculatedCost * factor : undefined;
    // The template's cost container with the captured field values and the resolved costs
    const baseContainer = config?.costContainer;
    const costContainer: CostContainer | undefined = baseContainer && {
      ...baseContainer,
      variables: Object.fromEntries(
        rawValues.map(([token, value]) => [
          token,
          { ...(baseContainer.variables?.[token] ?? { key: token }), value: Number(value) }
        ])
      ),
      unitCost,
      calculatedCost,
      monthlyFactor: factor
    };
    return {
      activity,
      recurrence,
      recaptureLimitEnabled,
      taskTargetEnabled,
      isSingleField,
      factor,
      variables,
      edited,
      unitValue,
      capture,
      target,
      captureFilled,
      targetFilled,
      unitFilled,
      calculatedCost,
      monthlyCost,
      costContainer
    };
  });

  // Submit is allowed only when every activity has its counts and a unit cost
  const canSubmit = resolved.every(item => item.captureFilled && item.targetFilled && item.unitFilled);

  // The read-only total under the cards: the sum of the estimated monthly costs, sent as is on Submit
  const totalCost = resolved.reduce((sum, item) => sum + (item.monthlyCost ?? 0), 0);

  const periodLabel = (recurrence?: string) => t(`campaignPlanning.period.${recurrence ?? 'NONE'}`);

  // Submit opens the confirmation; the server's preview says per activity whether a task is created now
  const openConfirm = () => {
    if (!canSubmit || !instanceId) return;
    setPreviews(undefined);
    setIsConfirmOpen(true);
    previewActivityTaskCreation(
      locationId,
      resolved.map(item => item.activity.identifier)
    )
      .then(list => setPreviews(Object.fromEntries(list.map(preview => [preview.actionIdentifier, preview]))))
      // Without the preview the dialog still shows the counts and costs; the creation sentence says the check failed
      .catch(() => setPreviews({}));
  };

  const submit = async () => {
    if (!canSubmit || !instanceId) return;
    setIsSubmitting(true);
    try {
      // Activities whose template names a cost tag report their estimated monthly cost as a tag count
      // (set per location, rolled up to the higher locations); the total is the one shown under the cards
      const tagged = resolved.filter(item => item.activity.actionTemplate?.actionTemplateConfig?.costTag);
      const limitSaves = resolved.map(item =>
        saveActionLocationRecaptureLimit({
          instanceIdentifier: instanceId,
          locationIdentifier: locationId,
          actionIdentifier: item.activity.identifier,
          count: Number(item.capture)
        })
      );
      // The tables and tag counts are persisted independently per activity
      await Promise.all([
        ...tagged.map(item =>
          setTagCount(
            locationId,
            {
              tag: item.activity.actionTemplate?.actionTemplateConfig?.costTag as string,
              count: item.monthlyCost ?? 0
            },
            instanceId
          )
        ),
        setTagCount(locationId, { tag: TAG_TOTAL_ACTIVITY_COST, count: totalCost }, instanceId),
        // An activity on the location counts as 1; a recurring one also reports the captures per task, and an
        // activity with a task target reports the target
        ...resolved.flatMap(item => {
          const config = item.activity.actionTemplate?.actionTemplateConfig;
          return [
            ...(config?.countTag ? [setTagCount(locationId, { tag: config.countTag, count: 1 }, instanceId)] : []),
            ...(config?.recurrenceCountTag && config.recurrence
              ? [setTagCount(locationId, { tag: config.recurrenceCountTag, count: Number(item.capture) }, instanceId)]
              : []),
            ...(item.taskTargetEnabled && config?.taskTargetTag
              ? [setTagCount(locationId, { tag: config.taskTargetTag, count: Number(item.target) }, instanceId)]
              : [])
          ];
        }),
        ...limitSaves,
        ...resolved
          .filter(item => item.taskTargetEnabled)
          .map(item =>
            saveTaskCountTarget({
              instanceIdentifier: instanceId,
              locationIdentifier: locationId,
              actionIdentifier: item.activity.identifier,
              count: Number(item.target)
            })
          ),
        ...resolved.map(item =>
          saveCostByLocation({
            instanceIdentifier: instanceId,
            locationIdentifier: locationId,
            actionIdentifier: item.activity.identifier,
            costContainer: item.costContainer,
            calculatedValue: item.monthlyCost
          })
        )
      ]);
      toast.success(t('campaignPlanning.activitiesSaved'));
      // Report the tasks created on submission (createUponSubmission) and failed creations
      const limits = await Promise.all(limitSaves);
      limits.forEach((limit, index) => {
        const name = resolved[index].activity.title;
        if (limit.taskCreation?.outcome === 'CREATED') toast.info(t('campaignPlanning.taskCreated', { name }));
        if (limit.taskCreation?.outcome === 'FAILED') toast.warn(t('campaignPlanning.taskCreationFailed', { name }));
      });
      setIsConfirmOpen(false);
    } catch (err) {
      toast.error(String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCost = (value?: number) => (value != null ? String(Math.round(value * 100) / 100) : '');

  return (
    <div className={styles.activityScroll}>
      <div className={styles.submitBar}>
        <button
          type="button"
          id="campaign-planning-activities-submit"
          className={styles.submit}
          disabled={!canSubmit || !instanceId || isSubmitting}
          onClick={openConfirm}
        >
          {t('buttons.submit')}
        </button>
      </div>
      {resolved.map(
        ({
          activity,
          recurrence,
          recaptureLimitEnabled,
          taskTargetEnabled,
          isSingleField,
          factor,
          variables,
          edited,
          unitValue,
          capture,
          target,
          calculatedCost,
          monthlyCost
        }) => {
          const isCollapsed = collapsed[activity.identifier];
          const isCardCollapsed = cardCollapsed[activity.identifier];
          const selectedMode = modeByActivity[activity.identifier] ?? TRANSPORT_MODES[0];
          const captureLabel = countLabel(activity, 'recaptureLimit', language, t('campaignPlanning.capturesPerTask'));
          const targetLabel = countLabel(
            activity,
            'taskTarget',
            language,
            recurrence
              ? t('campaignPlanning.tasksPer', { period: periodLabel(recurrence) })
              : t('campaignPlanning.tasksInTotal')
          );
          const captureId = `campaign-planning-activity-value-${activity.identifier}`;
          const targetId = `campaign-planning-activity-target-${activity.identifier}`;
          return (
            <div key={activity.identifier} className={styles.activityCard}>
              <button
                type="button"
                id={`campaign-planning-activity-toggle-${activity.identifier}`}
                className={
                  isCardCollapsed ? `${styles.activityHead} ${styles.activityHeadCollapsed}` : styles.activityHead
                }
                aria-expanded={!isCardCollapsed}
                onClick={() => toggleCard(activity.identifier)}
              >
                <span className={styles.activityTitle}>{activity.title}</span>
                <BsChevronDown
                  className={isCardCollapsed ? styles.transportChevronCollapsed : styles.transportChevron}
                />
              </button>
              {!isCardCollapsed && (
                <>
                  <div className={styles.editField}>
                    <label className={styles.fieldLabel} htmlFor={captureId}>
                      {captureLabel}
                    </label>
                    <span className={styles.editInputWrap}>
                      <input
                        id={captureId}
                        className={styles.editInput}
                        type="number"
                        inputMode="decimal"
                        value={capture}
                        readOnly={!recaptureLimitEnabled}
                        disabled={!recaptureLimitEnabled}
                        onChange={e => setCapture(activity.identifier, e.target.value)}
                      />
                    </span>
                  </div>
                  {taskTargetEnabled && (
                    <div className={styles.editField}>
                      <label className={styles.fieldLabel} htmlFor={targetId}>
                        {targetLabel}
                      </label>
                      <span className={styles.editInputWrap}>
                        <input
                          id={targetId}
                          className={styles.editInput}
                          type="number"
                          inputMode="decimal"
                          value={target}
                          onChange={e => setTarget(activity.identifier, e.target.value)}
                        />
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    id={`campaign-planning-transport-toggle-${activity.identifier}`}
                    className={styles.transportToggle}
                    aria-expanded={!isCollapsed}
                    onClick={() => toggle(activity.identifier)}
                  >
                    <span>{t('campaignPlanning.transportAndCost')}</span>
                    <BsChevronDown
                      className={isCollapsed ? styles.transportChevronCollapsed : styles.transportChevron}
                    />
                  </button>
                  {!isCollapsed && (
                    <>
                      <div className={styles.segRow}>
                        {TRANSPORT_MODES.map(mode => (
                          <button
                            key={mode}
                            type="button"
                            className={mode === selectedMode ? `${styles.seg} ${styles.segActive}` : styles.seg}
                            aria-pressed={mode === selectedMode}
                            onClick={() => selectMode(activity.identifier, mode)}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                      {variables.map(([token, variable]) => {
                        const inputId = `campaign-planning-cost-${activity.identifier}-${token}`;
                        // A constant defined on the template isn't entered by the user
                        const isReadOnly = variable.source === 'CONSTANT';
                        const current = edited[token] ?? initialValue(variable);
                        return (
                          <div key={token} className={styles.editField}>
                            <label className={styles.fieldLabel} htmlFor={inputId}>
                              {variable.label ?? variable.name ?? token}
                            </label>
                            <span className={styles.editInputWrap}>
                              <input
                                id={inputId}
                                className={styles.editInput}
                                type="number"
                                inputMode="decimal"
                                value={current}
                                readOnly={isReadOnly}
                                onChange={e => setValue(activity.identifier, token, e.target.value)}
                              />
                              {variable.unit && <span className={styles.editUnit}>{variable.unit}</span>}
                            </span>
                          </div>
                        );
                      })}
                      {!isSingleField && (
                        <div className={styles.editField}>
                          <label
                            className={styles.fieldLabel}
                            htmlFor={`campaign-planning-cost-${activity.identifier}-unit`}
                          >
                            {t('campaignPlanning.unitCost')}
                          </label>
                          <span className={styles.editInputWrap}>
                            <input
                              id={`campaign-planning-cost-${activity.identifier}-unit`}
                              className={styles.editInput}
                              type="number"
                              inputMode="decimal"
                              value={unitValue}
                              onChange={e => setUnitCost(activity.identifier, e.target.value)}
                            />
                          </span>
                        </div>
                      )}
                      {/* The cost per period only differs from the monthly cost when the period is not a month */}
                      {factor !== 1 && (
                        <div className={styles.editField}>
                          <label
                            className={styles.fieldLabel}
                            htmlFor={`campaign-planning-cost-${activity.identifier}-calculated`}
                          >
                            {t('campaignPlanning.calculatedCostPer', { period: periodLabel(recurrence) })}
                          </label>
                          <span className={styles.editInputWrap}>
                            <input
                              id={`campaign-planning-cost-${activity.identifier}-calculated`}
                              className={styles.editInput}
                              type="number"
                              readOnly
                              value={formatCost(calculatedCost)}
                            />
                          </span>
                        </div>
                      )}
                      <div className={styles.editField}>
                        <label
                          className={styles.fieldLabel}
                          htmlFor={`campaign-planning-cost-${activity.identifier}-monthly`}
                        >
                          {t('campaignPlanning.monthlyCost')}
                        </label>
                        <span className={styles.editInputWrap}>
                          <input
                            id={`campaign-planning-cost-${activity.identifier}-monthly`}
                            className={styles.editInput}
                            type="number"
                            readOnly
                            value={formatCost(monthlyCost)}
                          />
                        </span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          );
        }
      )}
      <ActivityTotal
        id="campaign-planning-activity-total-cost"
        label={t('campaignPlanning.monthlyTotal')}
        value={totalCost}
      />
      {renderSummary(totalCost)}
      {isConfirmOpen && (
        <ActivityConfirmDialog
          items={resolved.map(item => ({
            activity: item.activity,
            recaptureLimit: Number(item.capture),
            taskTarget: item.taskTargetEnabled ? Number(item.target) : undefined,
            unitCost: Number(item.unitValue),
            calculatedCost: item.calculatedCost ?? 0,
            monthlyCost: item.monthlyCost ?? 0,
            preview: previews?.[item.activity.identifier]
          }))}
          isLoading={!previews}
          isSaving={isSubmitting}
          monthlyTotal={totalCost}
          onConfirm={submit}
          onClose={() => setIsConfirmOpen(false)}
        />
      )}
    </div>
  );
};

export default ActivityTab;
