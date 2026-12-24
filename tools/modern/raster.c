// Fills triangles into a depth-buffered picture. Each triangle: 3 vertices of (x, y, depth), then one colour.
#include <math.h>
void fill(const float *t, const unsigned char *c, int n, int W, unsigned char *col, unsigned char *alpha, float *z) {
  for (int k = 0; k < n; k++) {
    const float *q = t + k * 9; float x0 = q[0], y0 = q[1], d0 = q[2], x1 = q[3], y1 = q[4], d1 = q[5], x2 = q[6], y2 = q[7], d2 = q[8];
    float den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (fabsf(den) < 1e-9f) continue;
    int ax = (int)floorf(fminf(x0, fminf(x1, x2))), bx = (int)ceilf(fmaxf(x0, fmaxf(x1, x2))), ay = (int)floorf(fminf(y0, fminf(y1, y2))), by = (int)ceilf(fmaxf(y0, fmaxf(y1, y2)));
    if (ax < 0) ax = 0; if (ay < 0) ay = 0; if (bx > W - 1) bx = W - 1; if (by > W - 1) by = W - 1;
    for (int y = ay; y <= by; y++) for (int x = ax; x <= bx; x++) {
      float px = x + .5f, py = y + .5f, a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den, b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den, g = 1 - a - b;
      if (a < -1e-4f || b < -1e-4f || g < -1e-4f) continue;
      float d = a * d0 + b * d1 + g * d2; int i = y * W + x; if (d <= z[i]) continue;
      z[i] = d; alpha[i] = 1; col[i * 3] = c[k * 3]; col[i * 3 + 1] = c[k * 3 + 1]; col[i * 3 + 2] = c[k * 3 + 2];
    }
  }
}
