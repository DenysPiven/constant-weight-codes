CFLAGS ?= -O3 -march=native

all: search/hunt3 search/vfy

search/hunt3: search/hunt3.c
	cc $(CFLAGS) -o $@ $<

search/vfy: search/vfy.c
	cc $(CFLAGS) -o $@ $<

# Local preview of the site at http://localhost:8000
serve:
	python3 tools/records.py
	cd docs && python3 -m http.server 8000

clean:
	rm -rf search/hunt3 search/vfy

.PHONY: all serve clean
