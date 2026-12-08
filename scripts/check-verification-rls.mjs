import { createClient } from '@supabase/supabase-js';

const requiredEnv = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'VERIFICATION_TEST_EMAIL',
  'VERIFICATION_TEST_PASSWORD',
];

for (const name of requiredEnv) {
  if (!process.env[name]) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
}

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

function expectPermissionDenied(label, error) {
  const message = error?.message ?? '';
  if (!error || (error.code !== '42501' && !/permission denied|row-level security/i.test(message))) {
    throw new Error(`${label}: expected a permission-denied response.`);
  }
  console.log(`PASS ${label}`);
}

async function main() {
  const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({
    email: process.env.VERIFICATION_TEST_EMAIL,
    password: process.env.VERIFICATION_TEST_PASSWORD,
  });
  if (signInError) {
    throw new Error(`Could not sign in the verification test account: ${signInError.message}`);
  }

  const userId = signIn.user.id;
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('verification_status')
    .eq('id', userId)
    .single();

  if (profileError) {
    throw new Error(`Could not read the test account profile: ${profileError.message}`);
  }
  if (profile.verification_status !== 'pending') {
    throw new Error('VERIFICATION_TEST_EMAIL must belong to a pending member.');
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ verification_status: 'approved' })
    .eq('id', userId);
  expectPermissionDenied('Cannot update verification_status', updateError);

  const testObjectName = `${userId}/rls-check.png`;
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=',
    'base64',
  );
  const { error: uploadError } = await supabase.storage
    .from('verification')
    .upload(testObjectName, tinyPng, { contentType: 'image/png', upsert: false });

  if (
    uploadError &&
    Number(uploadError.statusCode) !== 409 &&
    !/already exists|resource already exists/i.test(uploadError.message)
  ) {
    throw new Error('Could not create the private-storage access fixture.');
  }

  const { error: downloadError } = await supabase.storage.from('verification').download(testObjectName);
  if (
    !downloadError ||
    !/object not found|not authorized|unauthorized|permission denied|row-level security/i.test(
      downloadError.message,
    )
  ) {
    throw new Error('The test account could read an object from the verification bucket.');
  }
  console.log('PASS Cannot read verification bucket objects');

  const testId = '00000000-0000-4000-8000-000000000001';
  const serviceOnlyCalls = [
    [
      'review_verification',
      {
        p_request_id: testId,
        p_admin_id: userId,
        p_decision: 'approved',
        p_reason: null,
      },
    ],
    ['ban_user', { p_admin_id: userId, p_target_id: testId, p_reason: 'RLS test' }],
  ];

  for (const [functionName, args] of serviceOnlyCalls) {
    const { error } = await supabase.rpc(functionName, args);
    expectPermissionDenied(`Cannot call ${functionName}`, error);
  }

  const { error: postError } = await supabase.from('posts').insert({
    author_id: userId,
    body: 'Verification RLS check',
  });
  expectPermissionDenied('Pending member cannot insert a post', postError);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
