import { Form, Input, Select } from 'antd';
import { previewPermissionCatalog } from '@/entities/project';

function PermissionRow({
  definition,
  role,
}: {
  definition: (typeof previewPermissionCatalog)[number];
  role: string;
}) {
  const form = Form.useFormInstance();
  const effect = Form.useWatch(['overrides', definition.code, 'effect'], form) ?? 'INHERIT';
  const allowed = definition.defaults.includes(role);
  return (
    <div className="permission-setting">
      <div className="permission-row">
        <span>{definition.label}</span>
        <Form.Item name={['overrides', definition.code, 'effect']} noStyle>
          <Select
            aria-label={definition.label}
            onChange={(value) => {
              if (value === 'INHERIT')
                form.setFieldValue(['overrides', definition.code, 'reason'], '');
            }}
            options={[
              { value: 'INHERIT', label: 'Inherit' },
              { value: 'ALLOW', label: 'Allow' },
              { value: 'DENY', label: 'Deny' },
            ]}
          />
        </Form.Item>
      </div>
      <p className="muted small">
        Sample {role.toLowerCase()} default: {allowed ? 'allowed' : 'denied'} · Effective preview:{' '}
        {(effect === 'INHERIT' ? allowed : effect === 'ALLOW') ? 'allowed' : 'denied'}
      </p>
      {effect !== 'INHERIT' && (
        <Form.Item
          name={['overrides', definition.code, 'reason']}
          label={`Reason for ${definition.label}`}
          rules={[
            { required: true, whitespace: true, message: 'Explain this permission override.' },
            { max: 500 },
          ]}
        >
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      )}
    </div>
  );
}

export function PermissionFields() {
  const form = Form.useFormInstance();
  const role = Form.useWatch('role', form) ?? 'Researcher';
  return (
    <>
      <p className="muted small">
        Inherit follows the selected role’s sample defaults. Each explicit allow or deny needs a
        reason. These controls do not grant system administration or access to another project.
      </p>
      <div className="permission-fields" aria-label="Project permission configuration">
        {previewPermissionCatalog.map((definition) => (
          <PermissionRow key={definition.code} definition={definition} role={role} />
        ))}
      </div>
    </>
  );
}
