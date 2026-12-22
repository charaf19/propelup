import { defineMiddleware } from 'astro:middleware';
import { bootstrap, getSession } from './server/auth';
import { can, routePermission } from './server/permissions';

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname.startsWith('/admin')) {
    await bootstrap();
    const session = await getSession(context);
    const publicRoute = ['/admin/login', '/admin/login/'].includes(context.url.pathname) || /^\/admin\/activation\/[a-f0-9]{64}\/?$/.test(context.url.pathname);
    if (!session && !publicRoute) return context.redirect('/admin/login/', 303);
    const permission = routePermission(context.url.pathname);
    if (session && permission && !can(session.role, permission)) return new Response('Accès refusé.', { status: 403 });
    context.locals.admin = session;
  }
  const response = await next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Frame-Options', 'DENY');
  if (context.url.pathname.startsWith('/admin')) {
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'");
  }
  return response;
});
