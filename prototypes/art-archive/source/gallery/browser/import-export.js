const CSV_FIELDS = [
  'id', 'title', 'artist', 'year', 'museum', 'category', 'included',
  'image', 'source', 'date_source', 'license', 'license_source', 'rights_status',
  'subject', 'subject_method', 'game_hall','game_wall',
];

function exportSelection() {
  const selected = data.filter(isOn);
  return {
    version: 3,
    project: 'Keynlock Art Archive',
    exported_at: new Date().toISOString(),
    total: data.length,
    selected: selected.length,
    rights_review_ids: [],
    excluded_ids: data.filter(p => !isOn(p)).map(p => p.id),
    placement_overrides: Object.fromEntries(Object.entries(state.placements).filter(([id,key])=>validIds.has(id)&&gameWallLabels.has(key))),
    category_overrides: Object.fromEntries(
      Object.entries(state.categories).filter(([id]) => validIds.has(id))
    ),
    subject_overrides: Object.fromEntries(
      Object.entries(state.subjects).filter(([id, name]) =>
        validIds.has(id) && [...SUBJECTS, UNKNOWN_SUBJECT].includes(name))
    ),
    paintings: selected.map(p => ({
      id: p.id,
      title: p.title,
      artist: p.artist,
      year: p.year,
      museum: p.museum,
      category: category(p),
      subject: subject(p),
      subject_method: subjectMethod(p),
      included: true,
      game_hall: placement(p).hall,
      game_wall: placement(p).wall,
      image: p.hd,
      source: p.page,
      date_source: p.dateSource,
      license: p.license,
      license_source: p.licenseSource,
      rights_status: p.rights,
    })),
  };
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function exportJson() {
  download('keynlock-art-selection.json', JSON.stringify(exportSelection(), null, 2), 'application/json');
}

function exportCsv() {
  const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  const lines = [
    CSV_FIELDS.map(quote).join(','),
    ...exportSelection().paintings.map(p => CSV_FIELDS.map(key => quote(p[key])).join(',')),
  ];
  download('keynlock-art-selection.csv', '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
}

async function importSelection(file) {
  const payload = JSON.parse(await file.text());
  if (!Array.isArray(payload.paintings)) throw new Error('Нет массива paintings');

  let matched = 0;
  if (payload.version >= 2 && Array.isArray(payload.excluded_ids)) {
    for (const painting of data) state.included[painting.id] = true;
    for (const id of payload.excluded_ids) {
      if (validIds.has(id)) state.included[id] = false;
    }
    if(payload.placement_overrides&&typeof payload.placement_overrides==='object'){
      for(const [id,key] of Object.entries(payload.placement_overrides))if(validIds.has(id)&&gameWallLabels.has(key))state.placements[id]=key;
    }
    if (payload.category_overrides && typeof payload.category_overrides === 'object') {
      for (const [id, name] of Object.entries(payload.category_overrides)) {
        if (validIds.has(id) && typeof name === 'string') state.categories[id] = name;
      }
    }
    if (payload.subject_overrides && typeof payload.subject_overrides === 'object') {
      for (const [id, name] of Object.entries(payload.subject_overrides)) {
        if (validIds.has(id) && [...SUBJECTS, UNKNOWN_SUBJECT].includes(name)) state.subjects[id] = name;
      }
    }
  }
  for (const painting of payload.paintings) {
    if (!validIds.has(painting.id)) continue;
    matched++;
    if (typeof painting.included === 'boolean') state.included[painting.id] = painting.included;
    if(typeof painting.game_hall==='string'&&typeof painting.game_wall==='string'){
      const key=painting.game_hall+'/'+painting.game_wall;
      if(gameWallLabels.has(key))state.placements[painting.id]=key;
    }
    if (typeof painting.category === 'string' && painting.category.trim()) {
      state.categories[painting.id] = painting.category;
    }
    if (typeof painting.subject === 'string'
      && [...SUBJECTS, UNKNOWN_SUBJECT].includes(painting.subject)
      && (painting.subject_method === 'manual' || !payload.subject_overrides)) {
      state.subjects[painting.id] = painting.subject;
    }
  }
  save();
  max = PAGE_SIZE;
  render();
  return matched;
}
