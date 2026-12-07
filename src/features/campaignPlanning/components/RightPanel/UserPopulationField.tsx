import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsCheckLg, BsPencil, BsXLg } from 'react-icons/bs';
import { formatTagValue } from '../../utils/tagCounts';
import modal from '../DeckModal/DeckModal.module.css';
import styles from './RightPanel.module.css';

interface Props {
  value?: number;
  canEdit: boolean;
  className?: string;
  onSave: (count: number) => Promise<void>;
}

const isWholeNumber = (value: string) => /^\d+$/.test(value);

const UserPopulationField = ({ value, canEdit, className, onSave }: Props) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = draft !== undefined;
  const canSave = isEditing && isWholeNumber(draft ?? '') && !isSaving;

  const save = () => {
    if (!canSave) return;
    setIsSaving(true);
    onSave(Number(draft))
      .then(() => {
        setDraft(undefined);
        setIsSaving(false);
      })
      .catch(() => setIsSaving(false));
  };

  return (
    <div className={[styles.field, styles.editField, className].filter(Boolean).join(' ')}>
      <label className={styles.fieldLabel} htmlFor="campaign-planning-user-population">
        {t('campaignPlanning.userPopulation')}
      </label>
      {isEditing ? (
        <span className={modal.rowControls}>
          <input
            id="campaign-planning-user-population"
            className={modal.rowInput}
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            autoFocus
            value={draft}
            style={{ width: `${Math.max((draft ?? '').length, 1) + 0.5}ch` }}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') save();
              if (e.key === 'Escape') setDraft(undefined);
            }}
          />
          <span className={modal.rowActions}>
            <button
              type="button"
              id="campaign-planning-save-user-population"
              className={`${modal.rowAction} ${modal.rowSave}`}
              title={t('campaignPlanning.saveTarget')}
              aria-label={t('campaignPlanning.saveTarget')}
              disabled={!canSave}
              onClick={save}
            >
              <BsCheckLg />
            </button>
            <button
              type="button"
              id="campaign-planning-cancel-user-population"
              className={`${modal.rowAction} ${modal.rowCancel}`}
              title={t('campaignPlanning.cancelTarget')}
              aria-label={t('campaignPlanning.cancelTarget')}
              onClick={() => setDraft(undefined)}
            >
              <BsXLg />
            </button>
          </span>
        </span>
      ) : (
        <span className={modal.rowControls}>
          <span className={styles.fieldValue}>{formatTagValue(value)}</span>
          {canEdit && (
            <button
              type="button"
              id="campaign-planning-edit-user-population"
              className={styles.editButton}
              title={t('campaignPlanning.editUserPopulation')}
              aria-label={t('campaignPlanning.editUserPopulation')}
              onClick={() => setDraft(value === undefined ? '' : String(Math.round(value)))}
            >
              <BsPencil />
            </button>
          )}
        </span>
      )}
    </div>
  );
};

export default UserPopulationField;
