// Automatic HTTP instrumentation middleware
// Automatic HTTP instrumentation middleware
app.use((req, res, next) => {
  const requestId = randomUUID();
  const startTime = process.hrtime.bigint();

  req.requestId = requestId;

  res.setHeader('X-Request-ID', requestId);

  res.once('finish', () => {
    const duration =
      Number(process.hrtime.bigint() - startTime) / 1_000_000;

    const context = {
      module: 'http',
      event: 'HTTP_REQUEST_COMPLETED',
      request_id: requestId,
      http_method: req.method,
      http_path: req.originalUrl.split('?')[0],
      http_status_code: res.statusCode,
      response_time_ms: Math.round(duration),
    };

    if (res.statusCode >= 500) {
      logger.error('HTTP request completed with server error', context);
    } else if (res.statusCode >= 400) {
      logger.warn('HTTP request completed with client error', context);
    } else {
      logger.info('HTTP request completed', context);
    }
  });

  res.once('close', () => {
    if (!res.writableFinished) {
      const duration =
        Number(process.hrtime.bigint() - startTime) / 1_000_000;

      logger.warn('HTTP request connection closed prematurely', {
        module: 'http',
        event: 'HTTP_REQUEST_ABORTED',
        request_id: requestId,
        http_method: req.method,
        http_path: req.originalUrl.split('?')[0],
        response_time_ms: Math.round(duration),
      });
    }
  });

  next();
});
