'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import {
  type FormState,
  login,
  recoverPassword,
  signup,
  updatePassword,
} from '@/app/(auth)/actions';
import { Button, Field, Input, StatusMessage } from '@/components/ui';

const initialState: FormState = {};

export function LoginForm({ returnTo }: { returnTo?: string }) {
  const [state, action, pending] = useActionState(login, initialState);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="returnTo" value={returnTo ?? '/app'} />
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Senha">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <StatusMessage error={state.error} />
      <Button disabled={pending}>{pending ? 'Entrando…' : 'Entrar'}</Button>
      <Link
        href="/recuperar-senha"
        className="text-center text-sm text-slate-400 hover:text-cyan-200"
      >
        Esqueci minha senha
      </Link>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Seu nome">
        <Input name="name" autoComplete="name" required maxLength={100} />
      </Field>
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Senha" hint="Mínimo de 10 caracteres, com maiúscula, minúscula e número.">
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
        />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>{pending ? 'Criando…' : 'Criar conta'}</Button>
    </form>
  );
}

export function RecoverForm() {
  const [state, action, pending] = useActionState(recoverPassword, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="E-mail">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>{pending ? 'Enviando…' : 'Enviar instruções'}</Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialState);
  return (
    <form action={action} className="grid gap-5">
      <Field label="Nova senha" hint="Mínimo de 10 caracteres, com maiúscula, minúscula e número.">
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
        />
      </Field>
      <StatusMessage error={state.error} success={state.success} />
      <Button disabled={pending}>{pending ? 'Salvando…' : 'Atualizar senha'}</Button>
    </form>
  );
}
