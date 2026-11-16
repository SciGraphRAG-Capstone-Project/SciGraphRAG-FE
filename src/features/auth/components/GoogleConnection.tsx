import { useState, useSyncExternalStore } from 'react';
import { Alert, Button } from 'antd';
import { googleConnection } from '../model/google-connection';
import { GoogleAccountLink } from './GoogleSignIn';

export function GoogleConnection() {
  const connected = useSyncExternalStore(googleConnection.subscribe, googleConnection.connected);
  const [setup, setSetup] = useState(false);
  return (
    <section className="surface panel">
      <h2>Google sign-in</h2>
      {connected ? (
        <Alert
          type="success"
          showIcon
          title="Google connected"
          description="You can sign in with Google. No additional linking is needed."
        />
      ) : (
        <div className="page-stack">
          <p>
            Already sign in with Google? No setup is needed. If you created your account with a
            password, you can add Google sign-in using the same verified email.
          </p>
          {setup ? (
            <GoogleAccountLink />
          ) : (
            <Button onClick={() => setSetup(true)}>Add Google sign-in</Button>
          )}
        </div>
      )}
    </section>
  );
}
