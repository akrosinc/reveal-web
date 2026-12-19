import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, Form, ListGroup, Modal } from 'react-bootstrap';
import Select, { MultiValue } from 'react-select';
import { DEVICE_PERMISSION_CREATE_TASK, DevicePermission, getDevicePermissionActions } from '../api';

interface Option {
  value: string;
  label: string;
}

// The device permissions a team can be given. Each applies to a list of actions.
const PERMISSION_OPTIONS: Option[] = [{ value: DEVICE_PERMISSION_CREATE_TASK, label: 'Create task' }];

const permissionLabel = (permission: string): string =>
  PERMISSION_OPTIONS.find(option => option.value === permission)?.label ?? permission;

interface Props {
  permissions: DevicePermission[];
  onChange: (permissions: DevicePermission[]) => void;
  disabled?: boolean;
}

// Device permissions of a team: the permissions added so far are listed; "Add permission" opens a dialog where a
// permission and its actions are chosen, and OK adds it to the list.
const DevicePermissionsSelection: React.FC<Props> = ({ permissions, onChange, disabled }) => {
  const [availableTitles, setAvailableTitles] = useState<string[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  // The permission being added (null) or edited (its name)
  const [editing, setEditing] = useState<string | null>(null);
  const [draftPermission, setDraftPermission] = useState<string>('');
  const [draftActions, setDraftActions] = useState<string[]>([]);

  useEffect(() => {
    getDevicePermissionActions()
      // only actions whose template allows creating tasks on the device are offered
      .then(actions => setAvailableTitles(actions.filter(action => action.allowDeviceCreation).map(action => action.title)))
      .catch(() => setAvailableTitles([]));
  }, []);

  // Permissions not added yet (the one being edited stays selectable)
  const permissionChoices = useMemo(
    () => PERMISSION_OPTIONS.filter(option => option.value === editing || !permissions.some(p => p.permission === option.value)),
    [editing, permissions]
  );

  // Titles already saved stay in the list so they can be seen and removed, even if the plan no longer allows them
  const actionOptions = useMemo<Option[]>(
    () =>
      Array.from(new Set([...availableTitles, ...draftActions])).map(title => ({ value: title, label: title })),
    [availableTitles, draftActions]
  );

  const openAdd = () => {
    setEditing(null);
    setDraftPermission(permissionChoices[0]?.value ?? '');
    setDraftActions([]);
    setShowDialog(true);
  };

  const openEdit = (permission: DevicePermission) => {
    setEditing(permission.permission);
    setDraftPermission(permission.permission);
    setDraftActions(permission.actions);
    setShowDialog(true);
  };

  const confirm = () => {
    const entry: DevicePermission = { permission: draftPermission, actions: draftActions };
    onChange(
      editing === null
        ? [...permissions, entry]
        : permissions.map(existing => (existing.permission === editing ? entry : existing))
    );
    setShowDialog(false);
  };

  const remove = (permission: string) => onChange(permissions.filter(existing => existing.permission !== permission));

  return (
    <Card>
      <Card.Header className="d-flex align-items-center justify-content-between">
        <span className="fw-semibold">Device permissions</span>
        {!disabled && (
          <Button size="sm" variant="primary" onClick={openAdd} disabled={!permissionChoices.length && editing === null}>
            Add permission
          </Button>
        )}
      </Card.Header>
      {permissions.length === 0 ? (
        <Card.Body className="text-muted">No device permissions added.</Card.Body>
      ) : (
        <ListGroup variant="flush">
          {permissions.map(permission => (
            <ListGroup.Item key={permission.permission} className="d-flex align-items-center justify-content-between gap-3">
              <div>
                <div className="fw-semibold">{permissionLabel(permission.permission)}</div>
                <div className="d-flex flex-wrap gap-1 mt-1">
                  {permission.actions.map(action => (
                    <Badge key={action} bg="secondary" className="fw-normal">
                      {action}
                    </Badge>
                  ))}
                </div>
              </div>
              {!disabled && (
                <div className="d-flex gap-2">
                  <Button size="sm" variant="outline-secondary" onClick={() => openEdit(permission)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="outline-danger" onClick={() => remove(permission.permission)}>
                    Remove
                  </Button>
                </div>
              )}
            </ListGroup.Item>
          ))}
        </ListGroup>
      )}

      <Modal show={showDialog} onHide={() => setShowDialog(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>{editing === null ? 'Add device permission' : 'Edit device permission'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label htmlFor="device-permission-name">Permission</Form.Label>
            <Form.Select
              id="device-permission-name"
              value={draftPermission}
              disabled={editing !== null}
              onChange={e => setDraftPermission(e.target.value)}
            >
              {permissionChoices.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <Form.Group>
            <Form.Label htmlFor="device-permission-actions-input">Activities</Form.Label>
            <Select<Option, true>
              id="device-permission-actions"
              inputId="device-permission-actions-input"
              className="custom-react-select-container"
              classNamePrefix="custom-react-select"
              menuPosition="fixed"
              styles={{ menu: base => ({ ...base, zIndex: 3000 }) }}
              isMulti
              options={actionOptions}
              value={actionOptions.filter(option => draftActions.includes(option.value))}
              placeholder="Select activities"
              noOptionsMessage={() => 'No activity of this instance allows it'}
              onChange={(selected: MultiValue<Option>) => setDraftActions(selected.map(option => option.value))}
            />
            <Form.Text muted>
              Members of this team can create tasks of the selected actions at their assigned locations. The team must also be
              assigned with the action selected.
            </Form.Text>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowDialog(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={confirm} disabled={!draftPermission || draftActions.length === 0}>
            OK
          </Button>
        </Modal.Footer>
      </Modal>
    </Card>
  );
};

export default DevicePermissionsSelection;
