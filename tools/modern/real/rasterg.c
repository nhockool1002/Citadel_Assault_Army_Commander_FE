// Rasterises triangles into a depth buffer and a buffer of interpolated attributes (a "G-buffer"):
// for every pixel the nearest surface's normal, texture-space position and world position, and its material.
// Q: n triangles x 3 vertices x (x, y, depth); A: n x 3 x NA attributes; mat: n material ids.
#include <math.h>
#include <stdint.h>
#define NA 9
void fill_g(const float *Q, const float *A, const int16_t *mat, int n, int W, int H, float *zb, float *attr, int16_t *mid) {
  for (int t = 0; t < n; t++) {
    const float *q = Q + t * 9, *a = A + t * 3 * NA;
    float x0 = q[0], y0 = q[1], z0 = q[2], x1 = q[3], y1 = q[4], z1 = q[5], x2 = q[6], y2 = q[7], z2 = q[8];
    float area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (fabsf(area) < 1e-7f) continue;
    int minx = (int)floorf(fminf(x0, fminf(x1, x2))), maxx = (int)ceilf(fmaxf(x0, fmaxf(x1, x2)));
    int miny = (int)floorf(fminf(y0, fminf(y1, y2))), maxy = (int)ceilf(fmaxf(y0, fmaxf(y1, y2)));
    if (minx < 0) minx = 0; if (miny < 0) miny = 0; if (maxx >= W) maxx = W - 1; if (maxy >= H) maxy = H - 1;
    float inv = 1.0f / area;
    for (int y = miny; y <= maxy; y++) for (int x = minx; x <= maxx; x++) {
      float px = x + 0.5f, py = y + 0.5f;
      float w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * inv, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * inv, w2 = 1.0f - w0 - w1;
      if (w0 < -1e-4f || w1 < -1e-4f || w2 < -1e-4f) continue;
      float z = w0 * z0 + w1 * z1 + w2 * z2; int i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; if (mid) mid[i] = mat[t];
      if (attr) { float *o = attr + (long)i * NA; for (int k = 0; k < NA; k++) o[k] = w0 * a[k] + w1 * a[NA + k] + w2 * a[2 * NA + k]; }
    }
  }
}

// Smooth 3D value noise and its fractal sum, for the materials.
static inline double h3(long long x, long long y, long long z) { unsigned int h = (unsigned int)(x * 374761393LL + y * 668265263LL + z * 2147483647LL); h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffff) / 65535.0; }
static inline double n3(double x, double y, double z) {
  double fx = floor(x), fy = floor(y), fz = floor(z); long long ix = (long long)fx, iy = (long long)fy, iz = (long long)fz; double u = x - fx, v = y - fy, w = z - fz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  double a = h3(ix, iy, iz) * (1 - u) + h3(ix + 1, iy, iz) * u, b = h3(ix, iy + 1, iz) * (1 - u) + h3(ix + 1, iy + 1, iz) * u, c = h3(ix, iy, iz + 1) * (1 - u) + h3(ix + 1, iy, iz + 1) * u, d = h3(ix, iy + 1, iz + 1) * (1 - u) + h3(ix + 1, iy + 1, iz + 1) * u;
  return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
}
void fbm3(const float *p, int n, double freq, int octaves, float *out) {
  for (int i = 0; i < n; i++) { double a = 0, s = 1, tot = 0, f = freq; for (int o = 0; o < octaves; o++) { double off = o * 17.3; a += n3((p[i * 3] + off) * f, (p[i * 3 + 1] + off) * f, (p[i * 3 + 2] + off) * f) * s; tot += s; s *= 0.5; f *= 2; } out[i] = (float)(a / tot); }
}
