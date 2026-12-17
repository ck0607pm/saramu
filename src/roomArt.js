// Native-resolution pixels for the room's architecture. The collision rectangles also
// supply the footprints so shelves, plinths and crystals line up with the playable map.
const motifs = {
  library: [
    '       hh   hh       ',
    '   hhhhcch hccchhhh  ',
    '  hcbbbbbcacbbbbbbch ',
    '  hcbbddbcacbdddbbch ',
    '  hcbbbbbcacbbbbbbch ',
    '  hcbbddbcacbbddbbch ',
    '  hcbbbbbcacbbbbbbch ',
    '  hcccccbcacbcccccc h',
    ' aaaaaaachahcaaaaaaaa',
    '         aha         ',
  ],
  observatory: [
    '         h          ', '       abbbba       ', '     ab cdb cba     ',
    '    b  c  d   cb    ', '    b c ddddc  b    ', '   a bddd hhddba    ',
    '    cd  hhh  cb     ', '    bdcc hh c b     ', '     bbcccc bb      ',
    '      abbbbba       ', '         cb         ', '       acddca       ', '     abccccccba     ',
  ],
  elements: [
    '           h        ', '          dhc       ', '         cdhcb      ',
    '     c   cdhcb  c   ', '    chc  cdhcb chb  ', '   bdhcb cdhcbcdhb  ',
    '   bcdhcbbdhccdhcb  ', '    bcdhccdhcdhcb   ', '     bcdccddcdcb    ',
    '      bcccddcca     ', '    abbcccccccba    ', '   aabbbbccbbbaaa   ',
  ],
  altar: [
    '          h         ', '         chc        ', '        cdhdc       ',
    '   h   bcdhdcb   h  ', '   d    cdhdc    d  ', '  acb    chc    acb ',
    '   b      c      b  ', '  accccccdhccccccca ', '   abcccbcccbccca   ',
    '    ababccdccaba    ', '  accccccccccccccca ', ' abbbbbccccccccbbbba',
  ],
  tower: [
    '         ccc        ', '        cdhhc       ', '       cdhdhhc      ',
    '       cdhhdhc      ', '      cdhdhhdcb     ', '      cddddhdcb     ',
    '      bccddcccb     ', '       bcccccb      ', '   hh   bcccb  hh   ',
    '   bdchhbbbbbhcdb   ', '    bcddccccddcb    ', '     bbccccccbb     ',
  ],
  hub: [
    '          h          ', '      ab cdc ba      ', '    bc  cdhdc  cb    ',
    '   b d  cdhdc  d b   ', '  b   dcdhhhdcd   b  ', ' hdccccddhhhddccccdh ',
    '  b   dcdhhhdcd   b  ', '   b d  cdhdc  d b   ', '    bc  cdhdc  cb    ',
    '      ab cdc ba      ', '          h          ', '    ab  b c b  ba    ',
  ],
}
const inks = [
  ['#201b26', '#503742', '#856050', '#b38c64', '#d6b28b'],
  ['#192233', '#36435d', '#5a7492', '#94aac0', '#dec89a'],
  ['#19282e', '#2e494c', '#4d7470', '#76a394', '#b2cba2'],
  ['#291e30', '#503345', '#865369', '#ad7581', '#ddb58c'],
  ['#2a222b', '#58404a', '#936953', '#b9986e', '#ddd0a5'],
  ['#192e2f', '#2e5147', '#4d806c', '#7bc192', '#a8f0ab'],
]

function stamp(ctx, room, x, y, scale = 1) {
  const rows = motifs[room.id]
  const palette = inks[room.palette]
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === ' ') continue
      ctx.fillStyle = palette['abcdh'.indexOf(row[i])]
      ctx.fillRect(x + i * scale, y + j * scale, scale, scale)
    }
  })
}

function shelf(ctx, x, y, w, h) {
  const fill = (dx, dy, width, height, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x + dx, y + dy, width, height)
  }
  fill(0, 0, w, h, '#241c27')
  fill(1, 0, w - 2, 2, '#a27b5f')
  const spines = ['#97696b', '#687776', '#ac8460', '#775965', '#8a736b']
  for (let row = 0; row < Math.max(1, Math.floor(h / 12)); row++) {
    const bottom = Math.min(h - 4, (row + 1) * 12)
    for (let i = 3; i < w - 3; i += 4) {
      const n = (i + x + row * 2) % spines.length
      const height = 5 + n
      fill(i, bottom - height, 3, height, spines[n])
      fill(i, bottom - 3, 2, 1, '#c2a181')
    }
    fill(1, bottom, w - 2, 2, '#70504a')
  }
  fill(0, 2, 2, h - 3, '#694b46')
  fill(w - 2, 2, 2, h - 3, '#513d40')
}

export function drawLandmarks(ctx, room) {
  const colors = inks[room.palette]
  // A repeated lintel and inset crest give the upper wall a readable silhouette.
  ctx.fillStyle = colors[0]
  ctx.fillRect(179, 1, 122, 29)
  ctx.fillStyle = colors[1]
  ctx.fillRect(180, 1, 120, 2)
  ctx.fillRect(180, 27, 120, 2)
  for (const x of [184, 200, 272, 288]) {
    ctx.fillStyle = colors[1]
    ctx.fillRect(x, 5, 7, 18)
    ctx.fillStyle = colors[2]
    ctx.fillRect(x + 1, 6, 1, 13)
    ctx.fillRect(x - 1, 23, 9, 2)
  }
  stamp(ctx, room, 220, 2, 2)
  if (room.id === 'hub') {
    for (const [x, y] of [[24, 48], [456, 48], [24, 224], [456, 224]]) {
      ctx.fillStyle = colors[1]
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        ctx.fillRect(x + dx * 6 - (dx > 0 ? 2 : 0), y + dy * 6, 3, 1)
        ctx.fillRect(x + dx * 6, y + dy * 6 - (dy > 0 ? 2 : 0), 1, 3)
      }
      ctx.fillStyle = colors[2]
      for (const [dx, dy] of [[0, -4], [0, 4], [-4, 0], [4, 0]]) ctx.fillRect(x + dx, y + dy, 1, 1)
    }
  }
  for (const [col, row, cols, rows] of room.blocks) {
    const x = col * 16, y = row * 16, w = cols * 16, h = rows * 16
    if (room.id === 'library') {
      shelf(ctx, x, y, w, h)
    } else if (cols >= 2) {
      ctx.fillStyle = colors[0]
      ctx.fillRect(x, y, w, h)
      ctx.fillStyle = colors[1]
      ctx.fillRect(x + 1, y + 1, w - 2, h - 4)
      ctx.fillStyle = colors[2]
      ctx.fillRect(x + 2, y + h - 6, w - 4, 1)
      stamp(ctx, room, x + Math.floor((w - 20) / 2), y + Math.floor((h - motifs[room.id].length) / 2) - 1)
    }
  }
}
