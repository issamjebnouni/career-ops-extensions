# Job-search extensions for career-ops

Extensions to [career-ops](https://github.com/santifer/career-ops), the open-source job-search pipeline by Santiago Fernández de Valderrama (santifer), MIT licence. career-ops is their work; the files here are my additions to my own setup.

I built them with Claude Code: I set the rules and checked the results, and much of the code was written by the agent.

## What is here
- `scan-api-jobs.mjs`: collects postings from JSearch and freehire and filters them.
- `scan-web-leads.mjs`: finds public hiring posts and job pages through web search (Exa via mcporter).
- `scan-relocue.mjs`: lists postings from the Relocue relocation board.
- `job-filters.mjs`: shared rules for seniority, visa or residency conditions and required languages.
- `resume-score.mjs`: offline writing checks for a CV in HTML.
- `patches/`: a fix so MyCareersFuture (Singapore) postings are not dropped by the location filter.

None of these scripts applies to a job or sends anything.

## Run
The scanners use career-ops' `path-resolver.mjs` and `js-yaml`, so copy them into a career-ops checkout, add the config files from `config/`, then:

    node scan-api-jobs.mjs --dry-run
    node scan-relocue.mjs

`scan-web-leads.mjs` also needs `mcporter` with the Exa server. JSearch needs `JSEARCH_API_KEY`; freehire needs no key.
`resume-score.mjs` runs on its own: `node resume-score.mjs cv.html`.
