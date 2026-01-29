/* 
 * Example Usage - How to use the ResourcePicker with different providers
 */

import { useState } from 'react';
import { ResourcePicker } from './components/ResourcePicker';
import { ResourceSelection } from './types';
import { GuruAdapter } from './providers/GuruAdapter';
// import { GoogleDriveAdapter } from './providers/GoogleDriveAdapter';  // Future
// import { SharePointAdapter } from './providers/SharePointAdapter';    // Future

// Example 1: Guru Provider
export function GuruPickerExample() {
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const guruToken = 'your_guru_access_token';
  const adapter = new GuruAdapter(guruToken);

  return (
    <div>
      <h2>Import from Guru</h2>
      <ResourcePicker
        adapter={adapter}
        onSelectionChange={setSelections}
        multiSelect={true}
      />
      <div>
        <h3>Selected: {selections.length} items</h3>
        <ul>
          {selections.map((sel, i) => (
            <li key={i}>
              {sel.kind}: {sel.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Example 2: Google Drive Provider (when implemented)
/*
export function GoogleDrivePickerExample() {
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const googleToken = 'your_google_access_token';
  const adapter = new GoogleDriveAdapter(googleToken);

  return (
    <div>
      <h2>Import from Google Drive</h2>
      <ResourcePicker
        adapter={adapter}
        onSelectionChange={setSelections}
        multiSelect={true}
      />
    </div>
  );
}
*/

// Example 3: SharePoint Provider (when implemented)
/*
export function SharePointPickerExample() {
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const sharePointToken = 'your_sharepoint_access_token';
  const adapter = new SharePointAdapter(sharePointToken);

  return (
    <div>
      <h2>Import from SharePoint</h2>
      <ResourcePicker
        adapter={adapter}
        onSelectionChange={setSelections}
        multiSelect={false}  // Single selection
      />
    </div>
  );
}
*/

// Example 4: Provider Switcher
export function MultiProviderExample() {
  const [provider, setProvider] = useState<'guru' | 'google' | 'sharepoint'>('guru');
  const [selections, setSelections] = useState<ResourceSelection[]>([]);

  const getAdapter = () => {
    switch (provider) {
      case 'guru':
        return new GuruAdapter('guru_token');
      // case 'google':
      //   return new GoogleDriveAdapter('google_token');
      // case 'sharepoint':
      //   return new SharePointAdapter('sharepoint_token');
      default:
        return new GuruAdapter('guru_token');
    }
  };

  return (
    <div>
      <select value={provider} onChange={(e) => setProvider(e.target.value as any)}>
        <option value="guru">Guru</option>
        <option value="google">Google Drive</option>
        <option value="sharepoint">SharePoint</option>
      </select>

      <ResourcePicker
        adapter={getAdapter()}
        onSelectionChange={setSelections}
        multiSelect={true}
      />
    </div>
  );
}

// Example 5: Handling Selections
export function SelectionHandlerExample() {
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const adapter = new GuruAdapter('token');

  const handleImport = async () => {
    for (const selection of selections) {
      console.log(`Importing ${selection.name}...`);
      
      // Provider-specific logic
      if (selection.provider === 'guru') {
        // Fetch card content from Guru
        const content = await fetchGuruCard(selection.resourceId);
        // Process content...
      } else if (selection.provider === 'google') {
        // Fetch file from Google Drive
        // const content = await fetchGoogleFile(selection.resourceId);
      }
      // etc.
    }
  };

  return (
    <div>
      <ResourcePicker
        adapter={adapter}
        onSelectionChange={setSelections}
        multiSelect={true}
      />
      
      <button onClick={handleImport} disabled={selections.length === 0}>
        Import {selections.length} item(s)
      </button>
    </div>
  );
}

// Helper function
async function fetchGuruCard(cardId: string) {
  // Implementation
  return { content: 'Card content...' };
}

// Example 6: Custom UI with the picker
export function CustomUIExample() {
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const adapter = new GuruAdapter('token');

  return (
    <div style={{ display: 'flex', gap: '20px' }}>
      {/* Left: Picker */}
      <div style={{ flex: 1 }}>
        <ResourcePicker
          adapter={adapter}
          onSelectionChange={setSelections}
          multiSelect={true}
        />
      </div>

      {/* Right: Custom preview */}
      <div style={{ flex: 1, background: '#f5f5f5', padding: '20px' }}>
        <h3>Preview</h3>
        {selections.length === 0 ? (
          <p>Select items to preview</p>
        ) : (
          <div>
            <p>{selections.length} items selected</p>
            <ul>
              {selections.map((sel, i) => (
                <li key={i}>
                  <strong>{sel.name}</strong>
                  <br />
                  <small>Type: {sel.kind}</small>
                  <br />
                  <small>Provider: {sel.provider}</small>
                  {sel.metadata && (
                    <div>
                      <small>Metadata: {JSON.stringify(sel.metadata)}</small>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
