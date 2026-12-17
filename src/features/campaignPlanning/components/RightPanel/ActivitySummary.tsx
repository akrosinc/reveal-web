import { useTranslation } from 'react-i18next';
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

  return (
    <div className={styles.summary}>
      <div className={styles.summaryTitle}>{t('campaignPlanning.activitySummary')}</div>
      {!isSite && (
        <div className={styles.summaryTable} role="table">
          <div className={`${styles.summaryRow} ${styles.summaryHead}`} role="row">
            <span role="columnheader">{t('campaignPlanning.action')}</span>
            <span role="columnheader" className={styles.summaryNumber}>
              {t('campaignPlanning.countColumn')}
            </span>
            <span role="columnheader" className={styles.summaryNumber}>
              {t('campaignPlanning.recurrenceColumn')}
            </span>
            <span role="columnheader" className={styles.summaryNumber}>
              {t('campaignPlanning.activityCost')}
            </span>
          </div>
          {actions.map(action => {
            const config = action.actionTemplate?.actionTemplateConfig;
            const count = (config?.countTag && values?.[config.countTag]) || 0;
            const recurrence = config?.recurrence && config.recurrenceCountTag ? values?.[config.recurrenceCountTag] : undefined;
            const cost = config?.costTag ? values?.[config.costTag] : undefined;
            return (
              <div key={action.identifier} className={styles.summaryRow} role="row">
                <span role="cell" className={styles.summaryAction} title={action.title}>
                  {action.title}
                </span>
                <span role="cell" className={styles.summaryNumber}>
                  {formatTagValue(count)}
                </span>
                <span role="cell" className={styles.summaryNumber}>
                  {config?.recurrence ? formatTagValue(recurrence ?? 0) : '–'}
                </span>
                <span role="cell" className={styles.summaryNumber}>
                  {formatCostValue(cost)}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <ActivityTotal id="campaign-planning-activity-summary-total" label={t('campaignPlanning.totalActivityCost')} value={total} />
    </div>
  );
};

export default ActivitySummary;
