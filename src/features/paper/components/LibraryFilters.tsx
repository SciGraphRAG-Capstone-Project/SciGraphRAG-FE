import { Button, Form, Input, InputNumber, Select, Space } from 'antd';
import type { PaperLibraryFilters } from '@/entities/paper/types';

type FilterValues = Omit<PaperLibraryFilters, 'hasWarning' | 'publicationYear'> & {
  publicationYear?: number | null;
  warning?: 'WITH_WARNING' | 'WITHOUT_WARNING';
};

export function LibraryFilters({ onApply }: { onApply: (filters: PaperLibraryFilters) => void }) {
  const [form] = Form.useForm<FilterValues>();
  return (
    <section className="surface panel library-filters" aria-label="Filter paper library">
      <Form
        name="paper-library-filters"
        form={form}
        layout="vertical"
        initialValues={{ sortBy: 'ADDED_AT', sortDirection: 'DESC' }}
        onFinish={({ warning, publicationYear, query, ...values }) =>
          onApply({
            ...values,
            query: query?.trim() || undefined,
            publicationYear: publicationYear ?? undefined,
            hasWarning: warning ? warning === 'WITH_WARNING' : undefined,
          })
        }
      >
        <div className="library-filter-grid">
          <Form.Item label="Search library" name="query" rules={[{ max: 200 }]}>
            <Input allowClear placeholder="Title, DOI, arXiv or provider ID" maxLength={200} />
          </Form.Item>
          <Form.Item label="Publication year" name="publicationYear">
            <InputNumber min={1000} max={3000} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Source" name="source">
            <Select
              allowClear
              placeholder="All sources"
              options={[
                { value: 'UPLOAD', label: 'Uploaded PDF' },
                { value: 'SEMANTIC_SCHOLAR', label: 'Semantic Scholar' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Paper status" name="status">
            <Select
              allowClear
              placeholder="All statuses"
              options={[
                { value: 'READY', label: 'Ready' },
                { value: 'PARTIAL', label: 'Partial' },
                { value: 'FAILED', label: 'Failed' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Domain warning" name="warning">
            <Select
              allowClear
              placeholder="All papers"
              options={[
                { value: 'WITH_WARNING', label: 'With warning' },
                { value: 'WITHOUT_WARNING', label: 'Without warning' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Sort by" name="sortBy">
            <Select
              options={[
                { value: 'ADDED_AT', label: 'Date added' },
                { value: 'TITLE', label: 'Title' },
                { value: 'PUBLICATION_YEAR', label: 'Publication year' },
                { value: 'SOURCE', label: 'Source' },
                { value: 'STATUS', label: 'Status' },
              ]}
            />
          </Form.Item>
          <Form.Item label="Sort order" name="sortDirection">
            <Select
              options={[
                { value: 'ASC', label: 'Ascending' },
                { value: 'DESC', label: 'Descending' },
              ]}
            />
          </Form.Item>
        </div>
        <Space wrap>
          <Button type="primary" htmlType="submit">
            Apply filters
          </Button>
          <Button
            onClick={() => {
              form.resetFields();
              onApply({});
            }}
          >
            Clear filters
          </Button>
        </Space>
      </Form>
    </section>
  );
}
