import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Admin login', robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm px-4 py-20">
      <h1 className="text-2xl font-bold">Admin login</h1>
      {/* LoginForm reads ?next= via useSearchParams */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
