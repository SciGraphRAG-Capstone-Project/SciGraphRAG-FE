import { useState } from 'react';
import { Alert, Button, Collapse, Form, Input, Radio, Select, Switch } from 'antd';
import { PageHeading } from '@/shared/components/PageHeading';
import '../admin.css';

export function Settings() {
  const [previewed, setPreviewed] = useState(false);
  return (
    <div className="page-stack admin-page admin-settings">
      <PageHeading
        title="Settings"
        description="Keep ordinary workspace preferences separate from technical configuration."
      />
      <section className="surface admin-settings-section">
        <h2>Workspace preferences</h2>
        <p className="muted">Preview the controls for a comfortable research workspace.</p>
        <Form
          layout="vertical"
          initialValues={{
            name: 'SciGraph research',
            appearance: 'system',
            citations: 'numbered',
            notifications: true,
          }}
          onFinish={() => setPreviewed(true)}
          onValuesChange={() => setPreviewed(false)}
        >
          <Form.Item
            label="Workspace name"
            name="name"
            rules={[{ required: true, whitespace: true, message: 'Enter a workspace name.' }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Appearance preference" name="appearance">
            <Select
              options={[
                { value: 'system', label: 'Follow system' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Citation style" name="citations">
            <Radio.Group
              options={[
                { value: 'numbered', label: 'Numbered' },
                { value: 'author', label: 'Author and year' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Processing notifications" name="notifications" valuePropName="checked">
            <Switch />
          </Form.Item>
          <p className="muted small">
            The theme button in the application header previews light and dark appearance.
          </p>
          <Button type="primary" htmlType="submit">
            Preview preferences
          </Button>
          {previewed && (
            <Alert
              className="admin-feedback"
              type="info"
              title="Preview only. Settings were not saved."
              description="Your choices are visible in this form until you leave the screen."
              showIcon
            />
          )}
        </Form>
      </section>
      <Collapse
        items={[
          {
            key: 'advanced',
            label: 'Advanced configuration',
            children: (
              <div>
                <p className="muted">
                  Public configuration example for the development team. This screen does not change
                  application connections.
                </p>
                <label className="admin-field-label" htmlFor="gateway-example">
                  Gateway origin · example
                </label>
                <Input id="gateway-example" readOnly value="http://localhost:8080" />
                <p className="muted small admin-feedback">
                  A public build setting, with no credentials. It is separate from workspace
                  preferences.
                </p>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
