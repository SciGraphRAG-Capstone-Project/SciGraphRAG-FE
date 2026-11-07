import { Link } from 'react-router-dom';
import { Result } from 'antd';

export default function NotFound() {
  return (
    <Result
      status="404"
      title="Page not found"
      subTitle="Return to your Projects to continue your research."
      extra={<Link to="/projects">Back to projects</Link>}
    />
  );
}
