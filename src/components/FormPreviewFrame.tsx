import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FormItemNode, FormModel, FormPreviewContextData, FormSelection } from '../types';

interface FormPreviewFrameProps {
  model: FormModel;
  selection: FormSelection | null;
  onSelect: (sel: FormSelection) => void;
}

const previewContextCache = new Map<string, FormPreviewContextData>();

// Singleton warm iframe kept alive on document.body so Chromium parses
// form-preview.js (1.3 MB) + viewer.css (340 KB) + icons.svg only ONCE per session.
let sharedIframe: HTMLIFrameElement | null = null;
let sharedIframeReady = false;
let sharedReadyListeners = new Set<() => void>();
let sharedSelectHandler: ((id: string, name: string) => void) | null = null;
let sharedMessageBound = false;
let sharedActiveOwner: symbol | null = null;

function ensureSharedMessageListener(): void {
  if (sharedMessageBound || typeof window === 'undefined') return;
  sharedMessageBound = true;
  window.addEventListener('message', (ev: MessageEvent) => {
    if (!sharedIframe || ev.source !== sharedIframe.contentWindow) return;
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'nexo-fp-ready') {
      sharedIframeReady = true;
      sharedReadyListeners.forEach((fn) => fn());
    } else if (msg.type === 'nexo-fp-select') {
      sharedSelectHandler?.(String(msg.id || ''), String(msg.name || ''));
    }
  });
}

function getOrCreateSharedIframe(): HTMLIFrameElement {
  ensureSharedMessageListener();
  if (sharedIframe && sharedIframe.isConnected) return sharedIframe;

  const iframe = document.createElement('iframe');
  iframe.src = './form-preview/index.html';
  iframe.title = 'Предпросмотр формы 1С';
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '-9999px';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.border = 'none';
  iframe.style.background = '#f2f2f2';
  iframe.style.zIndex = '2';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';
  iframe.addEventListener('load', () => {
    sharedIframeReady = true;
    sharedReadyListeners.forEach((fn) => fn());
  });
  document.body.appendChild(iframe);
  sharedIframe = iframe;
  return iframe;
}

function hideSharedIframe(owner: symbol): void {
  if (sharedActiveOwner !== owner || !sharedIframe) return;
  sharedActiveOwner = null;
  sharedIframe.style.visibility = 'hidden';
  sharedIframe.style.pointerEvents = 'none';
  sharedIframe.style.left = '-9999px';
  sharedIframe.style.top = '-9999px';
}

// Pre-warm the shared iframe once during browser idle time so even the very first form opens instantly
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.setTimeout(() => {
    try {
      if (document.body && !sharedIframe) {
        getOrCreateSharedIframe();
      }
    } catch {
      // ignore
    }
  }, 1500);
}

function findItemByUid(items: FormItemNode[], uid: string): FormItemNode | null {
  for (const it of items) {
    if (it.uid === uid) return it;
    const found = findItemByUid(it.children, uid);
    if (found) return found;
  }
  return null;
}

function findItemByIdOrName(items: FormItemNode[], id: string, name: string): FormItemNode | null {
  if (id) {
    for (const it of items) {
      if (it.id === id) return it;
      const found = findItemByIdOrName(it.children, id, '');
      if (found) return found;
    }
  }
  if (name) {
    const low = name.toLowerCase();
    for (const it of items) {
      if (it.name.toLowerCase() === low) return it;
      const found = findItemByIdOrName(it.children, '', name);
      if (found) return found;
    }
  }
  return null;
}

export const FormPreviewFrame: React.FC<FormPreviewFrameProps> = ({
  model,
  selection,
  onSelect,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ownerRef = useRef<symbol>(Symbol('fp-owner'));
  const [iframeReady, setIframeReady] = useState(sharedIframeReady);
  const [liveXml, setLiveXml] = useState<string>(model.rawXml);
  const [xmlRev, setXmlRev] = useState(0);
  const [ctxState, setCtxState] = useState<{ key: string; ready: boolean; data: FormPreviewContextData | null }>(
    () => {
      const cached = previewContextCache.get(model.formXmlPath);
      return cached
        ? { key: model.formXmlPath, ready: true, data: cached }
        : { key: model.formXmlPath, ready: false, data: null };
    }
  );
  const lastModelRef = useRef<FormModel>(model);
  const lastFormPathRef = useRef<string>(model.formXmlPath);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const modelRef = useRef(model);
  modelRef.current = model;

  const allItems = useMemo(() => {
    const list: FormItemNode[] = [];
    if (model.autoCommandBar) list.push(model.autoCommandBar);
    list.push(...model.childItems);
    return list;
  }, [model.autoCommandBar, model.childItems]);

  const selectedItem = useMemo(() => {
    if (!selection || selection.kind !== 'item') return null;
    return findItemByUid(allItems, selection.uid);
  }, [allItems, selection]);

  const selectedIdRef = useRef<string>('');
  const selectedNameRef = useRef<string>('');
  selectedIdRef.current = selectedItem?.id ?? '';
  selectedNameRef.current = selectedItem?.name ?? '';

  // Claim and track the shared warm iframe over our host container
  useEffect(() => {
    const owner = ownerRef.current;
    const iframe = getOrCreateSharedIframe();
    sharedActiveOwner = owner;

    sharedSelectHandler = (id: string, name: string) => {
      if (sharedActiveOwner !== owner) return;
      const curModel = modelRef.current;
      const roots: FormItemNode[] = [];
      if (curModel.autoCommandBar) roots.push(curModel.autoCommandBar);
      roots.push(...curModel.childItems);
      const hit = findItemByIdOrName(roots, id, name);
      if (hit) onSelectRef.current({ kind: 'item', uid: hit.uid });
      else onSelectRef.current({ kind: 'form' });
    };

    const onReady = () => setIframeReady(true);
    if (sharedIframeReady) {
      setIframeReady(true);
    } else {
      sharedReadyListeners.add(onReady);
      try {
        iframe.contentWindow?.postMessage({ type: 'nexo-fp-ping' }, '*');
      } catch {
        // ignore
      }
    }

    // Keep CSS pixels at native size. The preview defers its expensive layout pass.
    const style = iframe.style;
    const syncPos = () => {
      if (sharedActiveOwner !== owner || !hostRef.current) return;
      const r = hostRef.current.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) {
        style.visibility = 'hidden';
        style.pointerEvents = 'none';
        return;
      }
      style.left = `${Math.round(r.left)}px`;
      style.top = `${Math.round(r.top)}px`;
      style.visibility = 'visible';
      style.width = `${Math.round(r.width)}px`;
      style.height = `${Math.round(r.height)}px`;
      style.pointerEvents = 'auto';
    };
    syncPos();
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncPos();
      });
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncPos) : null;
    if (ro && hostRef.current) ro.observe(hostRef.current);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('scroll', scheduleSync, true);
    const intervalId = window.setInterval(syncPos, 250);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('scroll', scheduleSync, true);
      window.clearInterval(intervalId);
      sharedReadyListeners.delete(onReady);
      hideSharedIframe(owner);
    };
  }, []);

  // Only serialize when the user actually edits the model (skip redundant serialize on initial mount / tab switch)
  useEffect(() => {
    if (lastFormPathRef.current !== model.formXmlPath) {
      lastFormPathRef.current = model.formXmlPath;
      lastModelRef.current = model;
      setLiveXml(model.rawXml);
      setXmlRev((r) => r + 1);
      return;
    }
    if (lastModelRef.current === model) return;
    lastModelRef.current = model;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (window.ideApi?.serializeForm) {
          const xml = await window.ideApi.serializeForm(model);
          if (!cancelled && xml) {
            setLiveXml(xml);
            setXmlRev((r) => r + 1);
          }
        } else if (!cancelled) {
          setLiveXml(model.rawXml);
          setXmlRev((r) => r + 1);
        }
      } catch {
        if (!cancelled) {
          setLiveXml(model.rawXml);
          setXmlRev((r) => r + 1);
        }
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [model]);

  // Resolve configuration context (CommonPictures, CommonCommands, StyleItems, RefMeta, BaseForm)
  useEffect(() => {
    const key = model.formXmlPath;
    if (!key) {
      setCtxState({ key: '', ready: true, data: null });
      return;
    }
    const cached = previewContextCache.get(key);
    if (cached) {
      setCtxState({ key, ready: true, data: cached });
      return;
    }
    let cancelled = false;
    setCtxState({ key, ready: false, data: null });

    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) {
        setCtxState((prev) => (prev.key === key && !prev.ready ? { key, ready: true, data: null } : prev));
      }
    }, 250);

    if (window.ideApi?.loadFormPreviewContext) {
      window.ideApi
        .loadFormPreviewContext(key)
        .then((ctx) => {
          window.clearTimeout(fallbackTimer);
          if (cancelled) return;
          const data = ctx || {};
          if (previewContextCache.size > 60) {
            const firstKey = previewContextCache.keys().next().value;
            if (firstKey) previewContextCache.delete(firstKey);
          }
          previewContextCache.set(key, data);
          setCtxState({ key, ready: true, data });
        })
        .catch(() => {
          window.clearTimeout(fallbackTimer);
          if (!cancelled) setCtxState({ key, ready: true, data: null });
        });
    } else {
      window.clearTimeout(fallbackTimer);
      setCtxState({ key, ready: true, data: null });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
    };
  }, [model.formXmlPath]);

  // Push render payload once iframe & context are ready (deduplicated via renderSig inside iframe)
  useEffect(() => {
    if (!iframeReady || !sharedIframe?.contentWindow) return;
    if (sharedActiveOwner !== ownerRef.current) return;
    if (ctxState.key !== model.formXmlPath || !ctxState.ready) return;
    const previewCtx = ctxState.data;
    const renderSig = `${model.formXmlPath}|${xmlRev}|${previewCtx ? 'ctx1' : 'ctx0'}`;
    sharedIframe.contentWindow.postMessage(
      {
        type: 'nexo-fp-render',
        renderSig,
        formKey: model.formXmlPath,
        xml: liveXml,
        objectMetaXml: previewCtx?.objectMetaXml || model.objectMetaXml || '',
        baseFormXml: previewCtx?.baseFormXml || model.baseFormXml || '',
        styleItems: previewCtx?.styleItems || {},
        commonCommands: previewCtx?.commonCommands || {},
        commonPictures: previewCtx?.commonPictures || {},
        refMeta: previewCtx?.refMeta || {},
        selectedId: selectedIdRef.current,
        selectedName: selectedNameRef.current,
      },
      '*'
    );
  }, [iframeReady, liveXml, xmlRev, model.formXmlPath, model.objectMetaXml, model.baseFormXml, ctxState]);

  // Sync highlight when user clicks an element in the left tree
  useEffect(() => {
    if (!iframeReady || !sharedIframe?.contentWindow) return;
    if (sharedActiveOwner !== ownerRef.current) return;
    if (!selectedItem) return;
    sharedIframe.contentWindow.postMessage(
      {
        type: 'nexo-fp-highlight',
        id: selectedItem.id || '',
        name: selectedItem.name || '',
      },
      '*'
    );
  }, [iframeReady, selectedItem?.id, selectedItem?.name]);

  return (
    <div
      ref={hostRef}
      style={{
        width: '100%',
        height: '100%',
        background: '#f2f2f2',
      }}
    />
  );
};
