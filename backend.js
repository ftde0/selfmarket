const express = require("express");
const fs = require("fs")
const requestProto = require("./request_schema_p2_pb")
const responseProto = require("./response_schema_pb")
const appData = require("./testdata.json")


const app = express();
app.listen((appData.port || 80), () => {
    console.log("// selfmarket //");
    console.log("on port " + (appData.port || 80))
});
app.use(express.raw({
    "type": () => true,
    "limit": "2mb"
}))

app.get('/*', (req,res, next) => {
    if(req.originalUrl.includes("favicon")) return;
    console.log(req.originalUrl)
    try {next()}catch(error){}
})

app.use(express.static("./"))

app.post('/vending/api/ApiRequest', (req,res) => {
    //console.log(req.originalUrl, req.body.toString())
    if(req.body && req.body.toString().includes("request=")) {
        let requestBase64 = req.body.toString()
                            .split("request=")[1].split("&")[0]
        let request = requestProto.root.deserializeBinary(
            Buffer.from(requestBase64, "base64")
        ).toObject()
        console.log(request)

        let responseRoot = new responseProto.root()

        function addResponse(type, sourceReq) {
            let responseWrapper = new responseProto.root.Response()
            let responseProperties = new responseProto.responseProperties()
            responseProperties.setResult(0)
            responseWrapper.setProperties(responseProperties)

            switch(type) {
                case "ASSETS": {

                    // ASSETS request (app lists, search, preview)
                    // ASSETS could also include games, ringtones,
                    // wallpapers -- check response_schema.proto
                    
                    let results = appData.apps

                    if(sourceReq && sourceReq.query) {
                        if(sourceReq.query.startsWith("pub:")) {
                            // PUBLISHER search ("more from developer")
                            results = results.filter(s => {
                                return s.ownerId == sourceReq.query
                                                    .split("pub:")[1]
                            })
                        } else {
                            // STANDARD search
                            results = results.filter(s => {
                                return s.title.toLowerCase().includes(
                                    sourceReq.query.toLowerCase()
                                )
                            })
                        }
                    }

                    if(sourceReq && sourceReq.assetidList
                    && sourceReq.assetidList.length >= 1) {
                        results = results.filter(s => {
                            return sourceReq.assetidList.includes(s.id)
                        })
                    }

                    if(sourceReq && sourceReq.getvendinghistory
                    && appData.ownedAssetIds) {
                        results = results.filter(s => {
                            return appData.ownedAssetIds.includes(s.id)
                        })
                    }

                    if(sourceReq && sourceReq.entriescount) {
                        results = results.slice(0, sourceReq.entriescount)
                    } else {
                        results = results.slice(0,20)
                    }

                    let assets = new responseProto.responseAssets()

                    results.forEach(r => {
                        let asset = new responseProto.responseAsset()
                        asset.setId(r.id)
                        asset.setTitle(r.title)
                        asset.setType((r.isGame ? 4 : 1))
                        asset.setOwnername(r.ownerName)
                        asset.setOwnerid(r.ownerId)
                        asset.setVersion(r.version)
                        asset.setNumraters(r.numRaters)
                        asset.setRating(r.avgRating)
                        asset.setPackagename(r.packageName)
                        assets.addAsset(asset)

                        let extendo = new responseProto.responseAsset.ExtendedInfo()
                        extendo.setDescription(r.description)
                        extendo.setPromotionaldescription(r.promoDescription)
                        extendo.setInstallationsize(fs.statSync(r.apk).size)
                        extendo.setCategory((r.isGame ? "GAME" : "APPLICATION"))
                        extendo.setDownloadcount(r.numDownloads)
                        asset.setExtendedInfo(extendo)
                    })

                    assets.setTotalassets(results.length)
                    
                    responseWrapper.setAssets(assets)

                    break;
                }

                case "CATS": {

                    // CATEGORIES (send dummy)

                    let cats = new responseProto.responseCategories()

                    let cat = new responseProto.responseCategory()
                    cat.setAssettype(1)
                    cat.setCategoryid("apps")
                    cat.setCategorydisplay("z")
                    let apps = appData.apps.filter(s => {return !s.isGame})
                    apps.forEach(z => {
                        cat.addNewassets(z.id)
                    })
                    cats.addCategory(cat)
                    
                    let cat2 = new responseProto.responseCategory()
                    cat2.setAssettype(4)
                    cat2.setCategoryid("games")
                    cat2.setCategorydisplay("zz")
                    let games = appData.apps.filter(s => {return s.isGame})
                    games.forEach(z => {
                        cat2.addNewassets(z.id)
                    })
                    cats.addCategory(cat2)

                    responseWrapper.setCategories(cats)
                    break;
                }
                
                case "METADATA": {

                    // METADATA (send dummy)

                    let met = new responseProto.responseMetadata()
                    met.setLatestversioncode(0)
                    met.setPaidappsenabled(false)
                    met.setEnabledpostcomments(false)
                    responseWrapper.setMetadata(met)
                    break;
                }

                case "CARRIER": {

                    // CARRIER CHANNEL DATA (send dummy to disable)

                    let car = new responseProto.responseCarrierData()
                    car.setCarrierchannelenabled(false)
                    responseWrapper.setCarrier(car)
                    break;
                }

                case "COMMENTS": {

                    // APP COMMENTS (preview page)

                    if(!sourceReq) break;
                    let target = sourceReq.assetid
                    let matchingApp = appData.apps.filter(s => {
                        return s.id == target;
                    })

                    if(!matchingApp[0]) break;

                    matchingApp = matchingApp[0]

                    let c = matchingApp.comments;

                    let cmts = new responseProto.responseComments()
                    cmts.setCommentscount(c.length)
                    
                    let start = sourceReq.startindex || 0
                    let count = sourceReq.numentries || 3
                    c = c.slice(start, start + count)

                    c.forEach(comment => {
                        let cmt = new responseProto.responseComment()
                        cmt.setText(comment.text)
                        cmt.setRating(comment.rating)
                        cmt.setCreatorid(comment.creatorId)
                        cmt.setCreatorname(comment.creatorName)
                        cmt.setCreationtime(comment.creationTime)
                        cmts.addComment(cmt)
                    })

                    responseWrapper.setComments(cmts)
                
                    break;
                }

                case "INSTALL": {

                    // INSTALL command -- send apk link

                    if(!sourceReq) break;
                    let target = sourceReq.assetid
                    let matchingApp = appData.apps.filter(s => {
                        return s.id == target;
                    })

                    if(!matchingApp[0]) break;

                    matchingApp = matchingApp[0]

                    let signature = require("crypto").createHash("sha1").update(
                        fs.readFileSync(matchingApp.apk)
                    ).digest("base64").split("+").join("-")
                    .split("/").join("_")
                    .split("=").join("");

                    //console.log(signature)

                    let assetResp = new responseProto.getAssetResponse()
                    let assetGroup = new responseProto.getAssetResponse.Asset()
                    assetGroup.setAssetid(sourceReq.assetid)
                    assetGroup.setName(matchingApp.title)
                    assetGroup.setType("APPLICATION")
                    assetGroup.setPackagename(matchingApp.packageName)
                    assetGroup.setBloburl(
                        `http://${appData.ip}:${appData.port}/${matchingApp.apk}`
                    )
                    assetGroup.setSignature(signature)
                    assetGroup.setInstallsize(fs.statSync(matchingApp.apk).size)
                    assetResp.setAsset(assetGroup)

                    responseWrapper.setGetasset(assetResp)

                    break;
                }

                case "RECONSTRUCT": {

                    let r = new responseProto.reconstructDatabase()
                    responseWrapper.setDbreconstruct(r)

                    break;
                }
            }

            responseRoot.addResponse(responseWrapper)
        }

        function addImage(bytes) {
            let responseWrapper = new responseProto.root.Response()
            let responseProperties = new responseProto.responseProperties()
            responseProperties.setResult(0)
            responseWrapper.setProperties(responseProperties)

            let img = new responseProto.responseImage()
            img.setImage(bytes)
            responseWrapper.setImage(img)

            responseRoot.addResponse(responseWrapper)
        }

        if(request.requestContentList) {
            request.requestContentList.forEach(r => {
                if(r.assets) {
                    //console.log(r.assets)
                    addResponse("ASSETS", r.assets)
                } else if(r.category) {
                    //console.log(r.category)
                    addResponse("CATS")
                } else if(r.metadata) {
                    addResponse("METADATA")
                } else if(r.image) {
                    let target = r.image.assetid;
                    let matchingApp = appData.apps.filter(s => {
                        return s.id == target;
                    })
                    if(matchingApp[0] && matchingApp[0].icon) {
                        addImage(fs.readFileSync(matchingApp[0].icon))
                    } else {
                        addImage(Buffer.from(""))
                    }
                } else if(r.comments) {
                    addResponse("COMMENTS", r.comments)
                } else if(r.getassets) {
                    addResponse("INSTALL", r.getassets)
                } else if(r.carrier) {
                    addResponse("CARRIER")
                } else if(r.reconstructdb) {
                    addResponse("RECONSTRUCT")
                } else {
                    console.log([
                        `!!! app sent an unknown payload !!!`,
                        `raw body: ${req.body.toString()}`
                    ].join(" "))
                    addResponse()
                }
            })
        }

        let protoResponse = responseRoot.serializeBinary()
        protoResponse = Buffer.from(protoResponse)
        protoResponse = require("zlib").gzipSync(protoResponse)
        res.send(protoResponse)

    } else {
        res.send("")
    }
    //res.send("")
})
