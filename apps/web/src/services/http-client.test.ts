import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCsrfToken, getJson, HttpError, postJson } from './http-client';

describe('HTTP client headers', () => {
  afterEach(() => {
    clearCsrfToken();
    vi.unstubAllGlobals();
  });

  it('does not send a JSON content type for GET requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: [] })));
    vi.stubGlobal('fetch', fetchMock);

    await getJson('/catalog/genres', { query: { type: 'tv' } });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/v1/catalog/genres?type=tv',
      expect.objectContaining({ headers: {} }),
    );
  });

  it('sends a JSON content type for requests with a JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'item-id' })));
    vi.stubGlobal('fetch', fetchMock);

    await postJson('/example', { title: 'Arrival' });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/v1/example',
      expect.objectContaining({
        body: JSON.stringify({ title: 'Arrival' }),
        headers: { 'content-type': 'application/json' },
      }),
    );
  });

  it('refreshes the session and retries once when a request receives 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-123' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'u1' } })));
    vi.stubGlobal('fetch', fetchMock);

    const result = await getJson<{ user: { id: string } }>('/users/me');

    expect(result).toEqual({ user: { id: 'u1' } });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:3000/api/v1/users/me',
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'http://localhost:3000/api/v1/auth/csrf',
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      'http://localhost:3000/api/v1/auth/refresh',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-csrf-token': 'csrf-123' }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      'http://localhost:3000/api/v1/users/me',
      expect.anything(),
    );
  });

  it('deduplicates concurrent 401 responses into a single refresh request', async () => {
    let meAttempts = 0;
    let libraryAttempts = 0;
    let refreshCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf')) {
        return new Response(JSON.stringify({ csrfToken: 'csrf-123' }));
      }
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(JSON.stringify({ user: { id: 'u1' } }));
      }
      if (url.endsWith('/users/me')) {
        meAttempts += 1;
        if (meAttempts === 1) return new Response(null, { status: 401 });
        return new Response(JSON.stringify({ user: { id: 'u1' } }));
      }
      if (url.endsWith('/users/me/library')) {
        libraryAttempts += 1;
        if (libraryAttempts === 1) return new Response(null, { status: 401 });
        return new Response(JSON.stringify({ results: [] }));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const [me, library] = await Promise.all([
      getJson<{ user: { id: string } }>('/users/me'),
      getJson<{ results: unknown[] }>('/users/me/library'),
    ]);

    expect(me).toEqual({ user: { id: 'u1' } });
    expect(library).toEqual({ results: [] });
    expect(refreshCalls).toBe(1);
  });

  it('does not loop when refresh fails and throws the original 401 error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-123' })))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Session is invalid' } }),
          { status: 401 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getJson('/users/me')).rejects.toMatchObject({
      name: 'HttpError',
      status: 401,
      message: 'Authentication required',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not attempt refresh for /auth/login 401 responses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } }),
          { status: 401 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      postJson('/auth/login', { email: 'a@b.com', password: 'x' }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
