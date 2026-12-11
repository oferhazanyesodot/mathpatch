# Draws the extension icon: a square-root sign over an italic x, white on indigo.
import cairocffi as cairo, math, sys, os
OUT = sys.argv[1]

def draw(size, pad_frac):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    pad = size * pad_frac
    w = size - 2 * pad
    r = w * 0.22
    x0, y0 = pad, pad
    c.new_sub_path()
    c.arc(x0 + w - r, y0 + r, r, -math.pi / 2, 0)
    c.arc(x0 + w - r, y0 + w - r, r, 0, math.pi / 2)
    c.arc(x0 + r, y0 + w - r, r, math.pi / 2, math.pi)
    c.arc(x0 + r, y0 + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()
    g = cairo.LinearGradient(0, y0, 0, y0 + w)
    g.add_color_stop_rgb(0, 0.27, 0.36, 0.86)
    g.add_color_stop_rgb(1, 0.17, 0.22, 0.62)
    c.set_source(g)
    c.fill()

    # square-root sign
    lw = max(1.6, w * (0.085 if size >= 48 else 0.12))
    c.set_source_rgb(1, 1, 1)
    c.set_line_width(lw)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    P = lambda fx, fy: (x0 + w * fx, y0 + w * fy)
    c.move_to(*P(0.15, 0.56))
    c.line_to(*P(0.25, 0.50))
    c.line_to(*P(0.37, 0.78))
    c.line_to(*P(0.52, 0.22))
    c.line_to(*P(0.86, 0.22))
    c.stroke()
    # italic x under the bar
    if size >= 32:
        c.select_font_face('DejaVu Serif', cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_BOLD)
        c.set_font_size(w * 0.46)
        xb, yb, ew, eh, _, _ = c.text_extents('x')
        cx, cy = P(0.69, 0.60)
        c.move_to(cx - ew / 2 - xb, cy - eh / 2 - yb)
        c.show_text('x')
    else:
        c.set_line_width(lw * 0.9)
        a, b = P(0.60, 0.42), P(0.80, 0.70)
        c.move_to(*a); c.line_to(*b)
        c.move_to(b[0], a[1]); c.line_to(a[0], b[1])
        c.stroke()
    return s

for size in (16, 32, 48, 128):
    pad = 16 / 128 if size == 128 else (0.03 if size <= 32 else 0.06)
    draw(size, pad).write_to_png(os.path.join(OUT, f'icon{size}.png'))
# store tile
draw(440, 0.2).write_to_png(os.path.join(OUT, 'icon440.png'))
print('ok')
