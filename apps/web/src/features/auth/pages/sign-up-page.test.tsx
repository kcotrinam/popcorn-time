import { ThemeProvider, createTheme } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '@/services/http-client';

vi.mock('../auth.api', () => ({ register: vi.fn() }));

import { register } from '../auth.api';
import { SignUpPage } from './sign-up-page';

const registerMock = register as ReturnType<typeof vi.fn>;

function renderPage() {
  return render(
    <ThemeProvider theme={createTheme()}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/sign-up']}>
          <SignUpPage />
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

function submitForm() {
  fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Alex' } });
  fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'alex_1' } });
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));
}

describe('SignUpPage', () => {
  afterEach(() => vi.clearAllMocks());

  it('displays field-level validation details from HttpError', async () => {
    registerMock.mockRejectedValueOnce(
      new HttpError(400, 'Request validation failed', 'VALIDATION_ERROR', {
        formErrors: [],
        fieldErrors: {
          password: ['Too small: expected string to have >=12 characters'],
        },
      }),
    );

    renderPage();
    submitForm();

    expect(
      await screen.findByText('Password: Too small: expected string to have >=12 characters'),
    ).toBeTruthy();
  });

  it('displays the API error message when no field details are provided', async () => {
    registerMock.mockRejectedValueOnce(
      new HttpError(429, 'Too many requests. Please try again later.', 'TOO_MANY_REQUESTS'),
    );

    renderPage();
    submitForm();

    expect(await screen.findByText('Too many requests. Please try again later.')).toBeTruthy();
  });
});
