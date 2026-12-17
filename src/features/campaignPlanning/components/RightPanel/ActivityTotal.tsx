import { formatCostValue } from '../../utils/tagCounts';
import styles from './RightPanel.module.css';

interface Props {
  id: string;
  label: string;
  // The sum of the activity costs
  value?: number;
}

const ActivityTotal = ({ id, label, value }: Props) => (
  <div className={styles.activityTotal}>
    <div className={styles.editField}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <span className={styles.editInputWrap}>
        <input id={id} className={styles.editInput} type="text" readOnly value={formatCostValue(value)} />
      </span>
    </div>
  </div>
);

export default ActivityTotal;
