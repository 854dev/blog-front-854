// An original inline illustration: its ink and paper follow the active theme.
export function Workspace({ className = '' }: { className?: string }) {
  return <div className={`workspace ${className}`} aria-hidden="true">
    <svg viewBox="0 0 460 370" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><path d="M0 0v6" stroke="var(--ink)" strokeWidth=".7" opacity=".2" /></pattern>
      </defs>
      <ellipse cx="241" cy="327" rx="169" ry="13" fill="var(--layer-3)" />
      <g stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {/* window and a small slice of the outside */}
        <path d="M191 61q55-5 113-2l1 112-115 2Z" fill="var(--background)" />
        <path d="m198 66 98-1 1 100-99 1Z M247 65v101M198 115h99" />
        <path d="M199 140q15-24 28-11t19-8m3 22q24-28 46-7" stroke="var(--muted)" strokeWidth="1" />
        <circle cx="277" cy="87" r="8" stroke="var(--muted)" strokeWidth="1" />
        <path d="m185 174 125-1m-119-1-5 6 130-1-6-5" />
        {/* pinned paper */}
        <path d="m325 78 39 4-5 48-39-4Z" fill="var(--paper)" />
        <path d="m333 76 19 2-1 9-18-2Z" fill="var(--layer-3)" stroke="none" />
        <path d="m329 97 24 2m-25 6 19 2m-19 6 14 1" stroke="var(--muted)" strokeWidth="1" />
        {/* long angled lamp */}
        <path d="m76 240 23-75 52-52m-70 128 24-73 50-51" />
        <circle cx="102" cy="166" r="5" fill="var(--paper)" />
        <path d="M147 110q11-7 19 4l12 20-39 10 5-23Z" fill="var(--paper)" />
        <path d="m139 144 39-10m-36 6 31-8" />
        <path d="M155 141q7 7 12-3" fill="var(--accent)" stroke="var(--accent)" />
        <path d="m62 247 32-2 9 6-48 2Z" fill="var(--paper)" />
        {/* work table */}
        <path d="m43 259 315-10 62 19-319 14Z" fill="var(--paper)" />
        <path d="m43 259 1 8 57 23 319-15v-7M101 282v8" />
        <path d="m83 284-8 42 9 2 12-39m280-12 11 44 8-1-7-45M119 291l-1 30m240-43 2 39" fill="var(--paper)" />
        <path d="m111 287 297-14" strokeWidth=".6" />
        {/* notebook */}
        <path d="m116 254 51-3 25 10-53 4Z" fill="var(--layer-2)" />
        <path d="m116 257 22 12 54-5v-3m-53 4v4m-11-14 21-1m-15 4 23-2" strokeWidth="1" />
        {/* laptop */}
        <path d="m169 181 106-4 20 66-107 5Z" fill="var(--paper)" />
        <path d="m176 187 94-3 16 52-93 5Z" fill="var(--layer-2)" />
        <path d="m188 248 107-5 32 13-109 7Z" fill="var(--paper)" />
        <path d="m188 248 1 4 29 14 109-7v-3m-123-7 84-3 17 7-85 4Z" />
        <path d="m214 248 13 7m0-8 13 7m0-8 13 7m0-8 13 7m0-8 13 7m-70-3 85-4" strokeWidth=".7" opacity=".55" />
        <path d="m205 211-8 7 12 5m28-15 12 5-8 8m-16-15-5 19" strokeWidth="2" />
        <path d="m193 233 51-3" strokeWidth="1" stroke="var(--muted)" />
        {/* a mug, with a little steam */}
        <path d="m119 219 24-1-2 25q-11 6-20-1Z" fill="var(--paper)" />
        <ellipse cx="131" cy="219" rx="12" ry="3" />
        <path d="M144 222q16-2 10 11-4 5-12 3m-16-26q-6-5-1-10m10 10q5-7 0-13" />
        {/* books under the sleeping cat */}
        <path d="m312 238 70-3 15 8-69 4Z" fill="var(--paper)" />
        <path d="m312 238 1 8 15 7 69-5v-5m-69 4v6m5-3 58-4" />
        <path d="m308 250 70-3 18 8-68 4Z" fill="var(--layer-2)" />
        <path d="m308 250v7l20 7 68-5v-4m-68 4v5" />
        {/* curled up cat */}
        <path d="M327 233q-7-22 9-32 18-10 37 3 15 9 9 28-18 10-55 1Z" fill="var(--paper)" />
        <path d="m322 229-4-16 10 4 10-3 9-8 3 19q-1 16-16 16-10-1-12-12Z" fill="var(--paper)" />
        <path d="m322 213 5 9m18-12-3 11m-17 8 4 2 4-2m6-1 3 1m-9 6 3 1 2-2m-15-4-9-1m10 5-8 2m40-2q20 4 19-7-2-8-12-3" />
        <path d="m343 203 7 7m1-10 6 8m-30 15 2 3" opacity=".5" />
        {/* plant on the floor */}
        <path d="m39 283 28 1-4 35q-10 5-20-1Z" fill="var(--paper)" />
        <path d="m44 290 19 1m-10-8 2-47m0 30q-27-3-23-20 23 0 23 20Zm0-17q20-2 18-17-17 1-18 17Zm0-12q-17-6-11-21 14 6 11 21Z" fill="var(--layer-2)" />
        <path d="m46 297 2 17m6-16v17m6-17-1 15" strokeWidth=".7" />
        {/* pencil texture */}
        <path d="m79 310 4-20m305 23-8-32m-333-17 50 20m81-79 12 36m171-179v95" strokeWidth=".6" opacity=".45" />
        <path d="m173 184 14 62 4-2-14-60Z" fill="url(#hatch)" stroke="none" />
        <path d="m352 203q24 2 25 23l-18 4q5-13-7-27" fill="url(#hatch)" stroke="none" />
        <path d="m92 338 39 1m167-3 20-1m-147 8 90-2" stroke="var(--border)" />
      </g>
      <g fill="var(--muted)" fontFamily="Georgia, serif" fontSize="12" fontStyle="italic"><text x="349" y="181" transform="rotate(8 349 181)">z</text><text x="364" y="168" transform="rotate(8 364 168)">z</text></g>
      <path d="m106 96 2-7m-13 10-6-3m13 12-7 4" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
    <span className="illustration-caption">a little space to make things.</span>
  </div>;
}
