import http from 'k6/http';

let authToken: string | undefined;

const authURL = __ENV.AUTH_URL || '';
const authUsername = __ENV.AUTH_USERNAME || '';
const authPassword = __ENV.AUTH_PASSWORD || '';

const payload = JSON.stringify({
  AuthParameters: {
    USERNAME: authUsername,
    PASSWORD: authPassword,
  },
  authFlow: 'USER_PASSWORD_AUTH',
});

const params = {
  headers: {
    'Content-Type': 'application/x-amz-json-1.1',
    'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
  },
};

const authResponse = http.post(authURL, payload, params);

function checkAuthResponse(): void {
  if (authResponse.status !== 200) {
    throw new Error(
      `Login failed: status ${authResponse.status}, body: ${authResponse.body}`
    );
  }

  const body = authResponse.json() as {
    AuthenticationResult?: { IdToken?: string; AccessToken?: string };
  };
  const result = body?.AuthenticationResult;
  authToken = result?.IdToken ?? result?.AccessToken;

  if (!authToken) {
    throw new Error(
      `Login succeeded but no auth token in response: ${authResponse.body}`
    );
  }
}

checkAuthResponse();

export { authToken };
