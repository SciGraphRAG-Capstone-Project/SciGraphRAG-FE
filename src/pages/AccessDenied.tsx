import { Link } from 'react-router-dom';
import { Result, Space } from 'antd';

export default function AccessDenied() {
  return (
    <Result
      status="403"
      title="This project needs an invitation"
      subTitle="Ask the project owner for access or choose a project you already belong to. This is an access-denied design preview."
      extra={
        <Space wrap>
          <Link to="/projects">Choose a project</Link>
          <Link to="/invitations">Review invitations</Link>
          <Link to="/login">Switch account preview</Link>
        </Space>
      }
    />
  );
}
