import { useTranslation } from 'react-i18next';
import { formatCostValue } from '../../utils/tagCounts';
import styles from './RightPanel.module.css';

interface Props {
  // The sum of the activity costs: the calculated costs at a site, the aggregate at higher levels
  value?: number;
}

const ActivityTotal = ({ value }: Props) => {
  const { t } = useTranslation();
  return (
    <div className={styles.activityTotal}>
      <div className={styles.editField}>
        <label className={styles.fieldLabel} htmlFor="campaign-planning-activity-total-cost">
          {t('campaignPlanning.totalActivityCost')}
        </label>
        <span className={styles.editInputWrap}>
          <input
            id="campaign-planning-activity-total-cost"
            className={styles.editInput}
            type="text"
            readOnly
            value={formatCostValue(value)}
          />
        </span>
      </div>
    </div>
  );
};

export default ActivityTotal;
