CFLAGS ?= -O3 -march=native

all: search/cwc search/mis2 search/hunt search/hunt3 search/vfy

search/cwc: search/cwc.c
	cc $(CFLAGS) -o $@ $< -lpthread

search/mis2: search/mis2.c
	cc $(CFLAGS) -o $@ $<

search/hunt: search/hunt.c
	cc $(CFLAGS) -o $@ $<

search/hunt3: search/hunt3.c
	cc $(CFLAGS) -o $@ $<

search/vfy: search/vfy.c
	cc $(CFLAGS) -o $@ $<

# Local preview of the site at http://localhost:8000
serve:
	python3 tools/records.py
	cd docs && python3 -m http.server 8000

clean:
	rm -rf search/cwc search/mis2 search/hunt search/hunt3 search/vfy

.PHONY: all serve clean
