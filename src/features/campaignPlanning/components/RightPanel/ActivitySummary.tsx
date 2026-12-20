import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsChevronDown } from 'react-icons/bs';
import { TAG_TOTAL_ACTIVITY_COST } from '../../constants';
import { Action, TagValues } from '../../providers/types';
import { formatCostValue, formatTagValue } from '../../utils/tagCounts';
import ActivityTotal from './ActivityTotal';
import styles from './RightPanel.module.css';

interface Props {
  // Every action of the plan; its template names the tags holding the cost and the counts
  actions: Action[];
  // At a site: only the total cost, which is the total of the site's own activities
  isSite: boolean;
  siteTotal: number;
  // Above a site: the activity values of the selected area as aggregated from the tags
  values?: TagValues;
}

// Read-out under the added activities. A site shows the total cost only; a higher level lists every plan action with
// its aggregated count, recurrence count and cost, then the total.
const ActivitySummary = ({ actions, isSite, siteTotal, values }: Props) => {
  const { t } = useTranslation();
  const total = isSite ? siteTotal : values?.[TAG_TOTAL_ACTIVITY_COST];
  // Expanded by default; collapsing hides the list and the total
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className={styles.summary}>
      <button
        type="button"
        id="campaign-planning-activity-summary-toggle"
        className={styles.summaryToggle}
        aria-expanded={!isCollapsed}
        onClick={() => setIsCollapsed(current => !current)}
      >
        <span className={styles.summaryTitle}>{t('campaignPlanning.activitySummary')}</span>
        <BsChevronDown className={isCollapsed ? styles.transportChevronCollapsed : styles.transportChevron} />
      </button>
      {!isCollapsed && !isSite && (
        <div className={styles.summaryList}>
          {actions.map(action => {
            const config = action.actionTemplate?.actionTemplateConfig;
            const count = (config?.countTag && values?.[config.countTag]) || 0;
            const recurrence =
              config?.recurrence && config.recurrenceCountTag ? values?.[config.recurrenceCountTag] : undefined;
            const cost = config?.costTag ? values?.[config.costTag] : undefined;
            const stats = [
              { label: t('campaignPlanning.countColumn'), value: formatTagValue(count) },
              {
                label: t('campaignPlanning.recurrenceColumn'),
                value: config?.recurrence ? formatTagValue(recurrence ?? 0) : '–'
              },
              { label: t('campaignPlanning.activityCost'), value: formatCostValue(cost) }
            ];
            return (
              <div key={action.identifier} className={styles.summaryItem}>
                <div className={styles.summaryAction}>{action.title}</div>
                <dl className={styles.summaryStats}>
                  {stats.map(stat => (
                    <div key={stat.label} className={styles.summaryStat}>
                      <dt className={styles.summaryLabel}>{stat.label}</dt>
                      <dd className={styles.summaryValue}>{stat.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
      )}
      {!isCollapsed && (
        <ActivityTotal
          id="campaign-planning-activity-summary-total"
          label={t('campaignPlanning.totalActivityCost')}
          value={total}
        />
      )}
    </div>
  );
};

export default ActivitySummary;
