// 묶은 뒤 실행 파일(본체)의 아이콘과 이름 정보를 바꾼다.
// 리눅스에서 빌드할 때 wine 없이도 되도록 순수 자바스크립트(resedit)를 쓴다.

const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {

    if (context.electronPlatformName !== 'win32') {

        return;

    }

    const ResEdit = await import('resedit');
    const PE = await import('pe-library');
    const name = context.packager.appInfo.productFilename + '.exe';
    const exePath = path.join(context.appOutDir, name);
    const exe = PE.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
    const res = PE.NtExecutableResource.from(exe);

    // 아이콘
    const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
    const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
    const id = groups.length ? groups[0].id : 1;
    const lang = groups.length ? groups[0].lang : 1033;

    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map((i) => i.data));

    // 이름 정보 (작업 관리자 등에 보이는 이름)
    const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];

    if (vi) {

        const v = context.packager.appInfo.version.split('.').map((n) => parseInt(n, 10) || 0);
        const info = {
            ProductName: 'cocoNut 광고 등록',
            FileDescription: 'cocoNut 광고 등록',
            CompanyName: 'PalmtreeSoft',
            LegalCopyright: 'PalmtreeSoft',
            OriginalFilename: name,
            InternalName: 'cocoNut-AdManager'
        };

        for (const l of vi.getAllLanguagesForStringValues()) {

            vi.setStringValues(l, info);

        }

        vi.setFileVersion(v[0], v[1], v[2], 0);
        vi.setProductVersion(v[0], v[1], v[2], 0);
        vi.outputToResourceEntries(res.entries);

    }

    res.outputResource(exe);
    fs.writeFileSync(exePath, Buffer.from(exe.generate()));

};
