import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsChevronDown } from 'react-icons/bs';
import { TAG_TOTAL_ACTIVITY_COST } from '../../constants';
import { Action, TagValues } from '../../providers/types';
import { formatCostValue, formatTagValue } from '../../utils/tagCounts';
import ActivityTotal from './ActivityTotal';
import styles from './RightPanel.module.css';

interface Props {
  // Every action of the plan; its template names the tags holding the cost and the count
  actions: Action[];
  // The activity cost and count values of the selected area, summed over the sites below it
  values?: TagValues;
}

// Activity cards for a location above the sites: one per action, read-only, with the activities counted
// beside the title and the aggregated cost revealed on expanding the card
const AreaActivityTab = ({ actions, values }: Props) => {
  const { t } = useTranslation();
  // Cards are collapsed by id; the cost is revealed on expanding
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setExpanded(current => ({ ...current, [id]: !current[id] }));

  return (
    <div className={styles.activityScroll}>
      {actions.map(action => {
        const config = action.actionTemplate?.actionTemplateConfig;
        const count = (config?.countTag && values?.[config.countTag]) || 0;
        const recurrenceCount = (config?.recurrenceCountTag && values?.[config.recurrenceCountTag]) || 0;
        const cost = config?.costTag ? values?.[config.costTag] : undefined;
        const isExpanded = expanded[action.identifier];
        return (
          <div key={action.identifier} className={styles.activityCard}>
            <div className={styles.activityHead}>
              <span className={styles.activityTitle}>{action.title}</span>
              <input
                id={`campaign-planning-activity-count-${action.identifier}`}
                className={styles.activityValue}
                type="text"
                readOnly
                aria-label={t('campaignPlanning.activityCount', { name: action.title })}
                value={formatTagValue(count)}
              />
            </div>
            <button
              type="button"
              id={`campaign-planning-activity-cost-toggle-${action.identifier}`}
              className={styles.transportToggle}
              aria-expanded={!!isExpanded}
              onClick={() => toggle(action.identifier)}
            >
              <span>{t('campaignPlanning.activityCost')}</span>
              <BsChevronDown className={isExpanded ? styles.transportChevron : styles.transportChevronCollapsed} />
            </button>
            {isExpanded && (
              <>
                <div className={styles.editField}>
                  <label
                    className={styles.fieldLabel}
                    htmlFor={`campaign-planning-activity-recurrence-${action.identifier}`}
                  >
                    {t('campaignPlanning.recurrenceCount')}
                  </label>
                  <span className={styles.editInputWrap}>
                    <input
                      id={`campaign-planning-activity-recurrence-${action.identifier}`}
                      className={styles.editInput}
                      type="text"
                      readOnly
                      value={formatTagValue(recurrenceCount)}
                    />
                  </span>
                </div>
                <div className={styles.editField}>
                  <label
                    className={styles.fieldLabel}
                    htmlFor={`campaign-planning-activity-cost-${action.identifier}`}
                  >
                    {t('campaignPlanning.totalCost')}
                  </label>
                  <span className={styles.editInputWrap}>
                    <input
                      id={`campaign-planning-activity-cost-${action.identifier}`}
                      className={styles.editInput}
                      type="text"
                      readOnly
                      value={formatCostValue(cost)}
                    />
                  </span>
                </div>
              </>
            )}
          </div>
        );
      })}
      <ActivityTotal value={values?.[TAG_TOTAL_ACTIVITY_COST]} />
    </div>
  );
};

export default AreaActivityTab;
