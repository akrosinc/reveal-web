import React, { useEffect, useState } from 'react';
import { Button, Form, Modal } from 'react-bootstrap';
import { useForm } from 'react-hook-form';
import { Action } from '../../../../../plan/providers/types';
import { getActionTemplates, getActionTitles, getformList } from '../../../../../plan/api';
import Moment from 'moment';
import { toUtcString } from '../../../../../../utils';
import { useAppSelector } from '../../../../../../store/hooks';
import { useTranslation } from 'react-i18next';

interface Props {
  selectedAction?: Action;
  closeHandler: (action?: Action, isDeleted?: boolean) => void;
  planPeriod: {
    start: Date;
    end: Date;
  };
  viewOnly?: boolean;
}

const Actions = ({ closeHandler, planPeriod, selectedAction, viewOnly }: Props) => {
    const [actionTitles, setActionTitles] = useState<string[]>([]);
    const [actionTemplates, setActionTemplates] = useState<{ identifier: string; name?: string }[]>([]);
    const isDarkMode = useAppSelector(state => state.darkMode.value);

    useEffect(() => {
        getActionTitles().then(res => setActionTitles(res));
        getActionTemplates()
            .then(res => setActionTemplates(res))
            .catch(() => setActionTemplates([]));
    }, []);

    const {
        register,
        handleSubmit,
        formState: { errors, isDirty },
        setValue
    } = useForm<Action>({
        defaultValues: {
            conditions: selectedAction?.conditions,
            description: selectedAction?.description,
            identifier: selectedAction?.identifier,
            title: selectedAction?.title,
            actionTemplateIdentifier:
                selectedAction?.actionTemplateIdentifier ?? selectedAction?.actionTemplate?.identifier ?? '',
            timingPeriod:
                selectedAction !== undefined
                    ? {
                        start: Moment(selectedAction.timingPeriod.start).toDate(),
                        end: Moment(selectedAction.timingPeriod.end).toDate()
                    }
                    : planPeriod
        }
    });
    useEffect(() => {
        if (selectedAction?.title && actionTitles.length > 0) {
            setValue('title', selectedAction.title);
        }
    }, [actionTitles, selectedAction, setValue]);

    // The template options load asynchronously, so re-apply the selected value once they are present
    useEffect(() => {
        const templateId = selectedAction?.actionTemplateIdentifier ?? selectedAction?.actionTemplate?.identifier;
        if (templateId && actionTemplates.length > 0) {
            setValue('actionTemplateIdentifier', templateId);
        }
    }, [actionTemplates, selectedAction, setValue]);

    const { t } = useTranslation();

    useEffect(() => {
        getformList().then(res => {
            setValue('formIdentifier', selectedAction?.formIdentifier ?? '');
        });
    }, [setValue, selectedAction]);


    const submitHandler = (formData: any) => {
        formData.timingPeriod.start = toUtcString(formData.timingPeriod.start);
        formData.timingPeriod.end = toUtcString(formData.timingPeriod.end);
        if (!formData.actionTemplateIdentifier) {
            delete formData.actionTemplateIdentifier;
        }
        delete formData.actionTemplate;
        closeHandler(formData);
    };

    return (
        <Modal
            show={true}
            onHide={() => closeHandler()}
            backdrop="static"
            keyboard={false}
            centered
            contentClassName={isDarkMode ? 'bg-dark' : 'bg-white'}
        >
            <Modal.Header closeButton>
                <Modal.Title>{viewOnly ? t('planPage.viewAction') : (selectedAction ? t('planPage.editAction') : t('planPage.createAction'))}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <Form>
                    <Form.Group className="mb-2">
                        <Form.Label>{t('planPage.Title')}</Form.Label>
                        <Form.Select
                            id="action-title-input"
                            disabled={viewOnly}
                            {...register('title', {
                                required: t('planPage.actionTitleRequired'),
                            })}
                        >
                            <option value="">{t('planPage.actionTitlePlaceholder')}</option>
                            {actionTitles.map((el, index) => (
                                <option key={index} value={el}>
                                    {el}
                                </option>
                            ))}
                        </Form.Select>
                        {errors.title && <Form.Label className="text-danger">{errors.title.message}</Form.Label>}
                    </Form.Group>
                    <Form.Group className="mb-2">
                        <Form.Label>{t('planPage.actionTemplate')}</Form.Label>
                        <Form.Select
                            id="action-template-input"
                            disabled={viewOnly}
                            {...register('actionTemplateIdentifier')}
                        >
                            <option value="">No template</option>
                            {actionTemplates.map(el => (
                                <option key={el.identifier} value={el.identifier}>
                                    {el.name || el.identifier}
                                </option>
                            ))}
                        </Form.Select>
                    </Form.Group>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button
                    id="action-discard-button"
                    variant="secondary"
                    className={viewOnly ? "mx-auto" : "me-auto"}
                    onClick={() => {
                        closeHandler();
                    }}
                >
                    {viewOnly ? 'Close' : 'Discard'}
                </Button>
                {!viewOnly && (
                    <>
                        {selectedAction && <Button onClick={() => closeHandler(selectedAction, true)}>Delete</Button>}
                        <Button id="action-save-button" disabled={!isDirty} onClick={handleSubmit(submitHandler)}>
                            {selectedAction ? t('planPage.saveChanges') : t('planPage.createAction')}
                        </Button>
                    </>
                )}
            </Modal.Footer>
        </Modal>
    );
};

export default Actions;
