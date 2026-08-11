# Songs folder

Any audio files you place here manually will be served as static files at
`/songs/<filename>` when the site is deployed.

Note: on Netlify the deployed site's file system is read-only, so songs uploaded
through the app are stored in Netlify Blobs (persistent storage) and served by
the Netlify Function instead of being written into this folder. The app's Song
Library shows every song that has been added and prevents duplicate file names.
