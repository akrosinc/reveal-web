import { useTranslation } from 'react-i18next';
import { ConfirmationValues, confirmationText } from '../../utils/activityCost';
import DeckModal from '../DeckModal';
import styles from './AddActionModal.module.css';

interface Props {
  // One entry per activity; preview is missing while loading or when the check failed
  items: ConfirmationValues[];
  isLoading: boolean;
  isSaving: boolean;
  monthlyTotal: number;
  onConfirm: () => void;
  onClose: () => void;
}

// Shown before Submit: for each activity when its task is created, how often, and how many captures close it
const ActivityConfirmDialog = ({ items, isLoading, isSaving, monthlyTotal, onConfirm, onClose }: Props) => {
  const { t, i18n } = useTranslation();
  const language = i18n.language || 'en';

  return (
    <DeckModal title={t('campaignPlanning.confirmTitle')} subtitle={t('campaignPlanning.confirmSubtitle')} onClose={onClose}>
      <div className={styles.form}>
        {isLoading ? (
          <div className={styles.description}>{t('campaignPlanning.confirmLoading')}</div>
        ) : (
          items.map(item => (
            <div key={item.activity.identifier} className={styles.description}>
              {confirmationText(item, key => String(t(key)), language)}
            </div>
          ))
        )}
        <div className={styles.label}>
          {t('campaignPlanning.monthlyTotal')}: {monthlyTotal.toLocaleString(language, { maximumFractionDigits: 2 })}
        </div>
        <div className={styles.actions}>
          <button type="button" id="campaign-planning-confirm-cancel" className={styles.cancel} onClick={onClose}>
            {t('campaignPlanning.cancelButton')}
          </button>
          <button
            type="button"
            id="campaign-planning-confirm-save"
            className={styles.add}
            disabled={isLoading || isSaving}
            onClick={onConfirm}
          >
            {t('campaignPlanning.confirmButton')}
          </button>
        </div>
      </div>
    </DeckModal>
  );
};

export default ActivityConfirmDialog;
