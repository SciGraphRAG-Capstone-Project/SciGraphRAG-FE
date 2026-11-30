import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Space } from 'antd';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { adminApi } from '../api';
import type { DomainOntology, OntologyInput, OntologyTypeInput } from '../types';

function completeTypeCodes(items: OntologyTypeInput[]) {
  const used = new Set(items.map((item) => item.code?.toUpperCase()).filter(Boolean));
  return items.map((item) => {
    if (item.code) return item;
    const base =
      item.name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 100)
        .replace(/_$/g, '') || 'TYPE';
    let code = base;
    for (let suffix = 2; used.has(code); suffix += 1) {
      const ending = `_${suffix}`;
      code = `${base.slice(0, 100 - ending.length).replace(/_$/g, '')}${ending}`;
    }
    used.add(code);
    return { ...item, code };
  });
}

function TypeFields({ name, label }: { name: 'entityTypes' | 'relationTypes'; label: string }) {
  return (
    <section className="ontology-fields" aria-label={`${label} definitions`}>
      <h3>{label} types</h3>
      <Form.List name={name}>
        {(fields, { add, remove }) => (
          <>
            {fields.length === 0 && (
              <p className="inline-note">No {label.toLowerCase()} types added.</p>
            )}
            {fields.map(({ key, name: index, ...field }) => (
              <fieldset className="ontology-type-row" key={key}>
                <legend>
                  {label} type {index + 1}
                </legend>
                <Form.Item {...field} name={[index, 'code']} hidden>
                  <Input />
                </Form.Item>
                <div className="admin-form-grid">
                  <Form.Item
                    {...field}
                    name={[index, 'name']}
                    label="Name"
                    rules={[{ required: true, whitespace: true, max: 200 }]}
                  >
                    <Input maxLength={200} aria-label={`${label} ${index + 1} name`} />
                  </Form.Item>
                </div>
                <Form.Item
                  {...field}
                  name={[index, 'description']}
                  label="Description"
                  rules={[{ max: 2000 }]}
                >
                  <Input.TextArea
                    rows={2}
                    maxLength={2000}
                    aria-label={`${label} ${index + 1} description`}
                  />
                </Form.Item>
                <Button
                  danger
                  type="text"
                  icon={<MinusCircleOutlined aria-hidden="true" />}
                  onClick={() => remove(index)}
                  aria-label={`Remove ${label.toLowerCase()} type ${index + 1}`}
                >
                  Remove type
                </Button>
              </fieldset>
            ))}
            <Button
              block
              type="dashed"
              icon={<PlusOutlined aria-hidden="true" />}
              onClick={() => add({ name: '', description: '' })}
            >
              Add {label.toLowerCase()} type
            </Button>
          </>
        )}
      </Form.List>
    </section>
  );
}

export function OntologyForm({
  domainId,
  ontology,
  close,
  saved,
}: {
  domainId: string;
  ontology?: DomainOntology;
  close: () => void;
  saved: (result: DomainOntology) => Promise<void>;
}) {
  const [form] = Form.useForm<OntologyInput>();
  const create = useCommand(
    (input: OntologyInput, key) => adminApi.createRelease(domainId, input, key),
    saved,
  );
  const update = useMutation({
    mutationFn: (input: OntologyInput) => adminApi.updateRelease(domainId, input),
    onSuccess: saved,
  });
  const command = ontology ? update : create;
  useServerValidation(form, command.error, ['releaseVersion', 'entityTypes', 'relationTypes']);
  const types = (items: DomainOntology['entityTypes']) =>
    items.map(({ code, name, description }) => ({ code, name, description }));
  return (
    <Modal
      open
      width={760}
      title={ontology ? `Edit draft ${ontology.releaseVersion}` : 'Create ontology draft'}
      footer={null}
      onCancel={close}
      closable={!command.isPending}
      mask={{ closable: !command.isPending }}
      keyboard={!command.isPending}
    >
      <Form
        form={form}
        layout="vertical"
        disabled={command.isPending}
        initialValues={
          ontology
            ? {
                releaseVersion: ontology.releaseVersion,
                entityTypes: types(ontology.entityTypes),
                relationTypes: types(ontology.relationTypes),
              }
            : { entityTypes: [], relationTypes: [] }
        }
        onFinish={(input) =>
          command.mutate({
            ...input,
            entityTypes: completeTypeCodes(input.entityTypes),
            relationTypes: completeTypeCodes(input.relationTypes),
          })
        }
      >
        <Alert
          role="note"
          type="info"
          showIcon
          title="Published definitions are immutable. Review this draft before publishing."
        />
        <Form.Item
          name="releaseVersion"
          label="Release version"
          rules={[{ required: true, whitespace: true, max: 100 }]}
        >
          <Input
            disabled={Boolean(ontology) || command.isPending}
            maxLength={100}
            placeholder="For example, 1.0"
          />
        </Form.Item>
        <TypeFields name="entityTypes" label="Entity" />
        <TypeFields name="relationTypes" label="Relation" />
        <MutationFeedback error={command.error} />
        <Space className="form-actions">
          <Button onClick={close}>Cancel</Button>
          <Button htmlType="submit" type="primary" loading={command.isPending}>
            {ontology ? 'Save draft' : 'Create draft'}
          </Button>
        </Space>
      </Form>
    </Modal>
  );
}
