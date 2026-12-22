export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
}

export function errorHandler(error, req, res, next) {
  console.error("API request failed", {
    name: error?.name || "Error",
    code: error?.code,
    statusCode: error?.statusCode,
  });

  if (res.headersSent) {
    return next(error);
  }

  res.status(Number(error.statusCode) || 500).json({
    success: false,
    message: error.statusCode ? error.message : "Internal server error",
  });
}
