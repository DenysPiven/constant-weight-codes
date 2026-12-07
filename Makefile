CFLAGS ?= -O3 -march=native

all: search/cwc search/mis2

search/cwc: search/cwc.c
	cc $(CFLAGS) -o $@ $< -lpthread

search/mis2: search/mis2.c
	cc $(CFLAGS) -o $@ $<

# Local preview of the site at http://localhost:8000
serve:
	python3 tools/records.py
	rm -rf _site && mkdir -p _site && cp -r site/. _site/ && cp -r data _site/data && cp AGENT_PROMPT.md _site/data/
	cd _site && python3 -m http.server 8000

clean:
	rm -rf search/cwc search/mis2 _site

.PHONY: all serve clean
