--[[====================================================================
IMPACT ANIMATOR STUDIO IMPORTER v1.4.0
REAL KEYFRAMESEQUENCE IMPORTER
==========================================================================

Backend:
https://impact-animator-export.onrender.com

THIS VERSION IMPORTS THE NEW CANONICAL FORMAT:
payload.keyframeSequences

It reconstructs the EXACT:
KeyframeSequence
  -> Keyframe
      -> Pose hierarchy

It no longer has to guess joint tracks when the V5.0 export is present.

Also:
✓ actual avatar HumanoidDescription
✓ SourceUserId fallback
✓ rig pivots / multi-rig spacing
✓ one KeyframeSequence per rig
✓ #animsaves folder
✓ version check
✓ real keyframe count
====================================================================]]--

local HttpService=game:GetService("HttpService")
local Players=game:GetService("Players")
local Selection=game:GetService("Selection")
local ChangeHistoryService=game:GetService("ChangeHistoryService")

local PLUGIN_VERSION="1.4.0"
local BACKEND_BASE_URL="https://impact-animator-export.onrender.com"

local RED=Color3.fromRGB(205,28,40)
local RED2=Color3.fromRGB(239,39,55)
local BG=Color3.fromRGB(17,17,20)
local PANEL=Color3.fromRGB(25,25,30)
local INPUT=Color3.fromRGB(34,34,40)
local WHITE=Color3.fromRGB(244,244,247)
local MUTED=Color3.fromRGB(165,165,176)
local BORDER=Color3.fromRGB(58,58,68)

local toolbar=plugin:CreateToolbar("Impact Animator")
local openButton=toolbar:CreateButton(
	"Impact Animator Importer",
	"Import an IMP animation code",
	""
)

local widget=plugin:CreateDockWidgetPluginGui(
	"ImpactAnimatorImporterV140",
	DockWidgetPluginGuiInfo.new(
		Enum.InitialDockState.Float,false,false,
		500,380,410,310
	)
)
widget.Title="Impact Animator Importer"

local root=Instance.new("Frame")
root.Size=UDim2.fromScale(1,1)
root.BackgroundColor3=BG
root.BorderSizePixel=0
root.Parent=widget

local padding=Instance.new("UIPadding")
padding.PaddingLeft=UDim.new(0,16)
padding.PaddingRight=UDim.new(0,16)
padding.PaddingTop=UDim.new(0,16)
padding.PaddingBottom=UDim.new(0,16)
padding.Parent=root

local list=Instance.new("UIListLayout")
list.Padding=UDim.new(0,10)
list.SortOrder=Enum.SortOrder.LayoutOrder
list.Parent=root

local function rounded(o)
	local c=Instance.new("UICorner")
	c.CornerRadius=UDim.new(0,6)
	c.Parent=o

	local s=Instance.new("UIStroke")
	s.Color=BORDER
	s.Thickness=1
	s.Parent=o
end

local title=Instance.new("TextLabel")
title.LayoutOrder=1
title.Size=UDim2.new(1,0,0,34)
title.BackgroundTransparency=1
title.Text="IMPACT ANIMATOR IMPORTER"
title.TextColor3=RED
title.TextSize=19
title.Font=Enum.Font.GothamBold
title.TextXAlignment=Enum.TextXAlignment.Left
title.Parent=root

local version=Instance.new("TextLabel")
version.LayoutOrder=2
version.Size=UDim2.new(1,0,0,20)
version.BackgroundTransparency=1
version.Text="PLUGIN v"..PLUGIN_VERSION.." • REAL KEYFRAMES"
version.TextColor3=RED2
version.TextSize=10
version.Font=Enum.Font.GothamBold
version.TextXAlignment=Enum.TextXAlignment.Left
version.Parent=root

local subtitle=Instance.new("TextLabel")
subtitle.LayoutOrder=3
subtitle.Size=UDim2.new(1,0,0,34)
subtitle.BackgroundTransparency=1
subtitle.Text="Imports real KeyframeSequence data, avatar appearance, and rig spacing."
subtitle.TextColor3=MUTED
subtitle.TextSize=11
subtitle.Font=Enum.Font.Gotham
subtitle.TextWrapped=true
subtitle.TextXAlignment=Enum.TextXAlignment.Left
subtitle.Parent=root

local codeBox=Instance.new("TextBox")
codeBox.LayoutOrder=4
codeBox.Size=UDim2.new(1,0,0,46)
codeBox.BackgroundColor3=INPUT
codeBox.BorderSizePixel=0
codeBox.PlaceholderText="IMPXXXXXXXX"
codeBox.PlaceholderColor3=Color3.fromRGB(115,115,126)
codeBox.Text=""
codeBox.TextColor3=WHITE
codeBox.TextSize=15
codeBox.Font=Enum.Font.Code
codeBox.ClearTextOnFocus=false
codeBox.TextXAlignment=Enum.TextXAlignment.Center
codeBox.Parent=root
rounded(codeBox)

local importButton=Instance.new("TextButton")
importButton.LayoutOrder=5
importButton.Size=UDim2.new(1,0,0,44)
importButton.BackgroundColor3=RED
importButton.BorderSizePixel=0
importButton.Text="IMPORT"
importButton.TextColor3=WHITE
importButton.TextSize=14
importButton.Font=Enum.Font.GothamBold
importButton.Parent=root
rounded(importButton)

local statusPanel=Instance.new("Frame")
statusPanel.LayoutOrder=6
statusPanel.Size=UDim2.new(1,0,0,130)
statusPanel.BackgroundColor3=PANEL
statusPanel.BorderSizePixel=0
statusPanel.Parent=root
rounded(statusPanel)

local status=Instance.new("TextLabel")
status.Size=UDim2.new(1,-20,1,-16)
status.Position=UDim2.fromOffset(10,8)
status.BackgroundTransparency=1
status.Text="READY • Generate a new V5.0 IMP code."
status.TextColor3=RED
status.TextSize=11
status.Font=Enum.Font.GothamBold
status.TextWrapped=true
status.TextXAlignment=Enum.TextXAlignment.Left
status.TextYAlignment=Enum.TextYAlignment.Top
status.Parent=statusPanel

openButton.Click:Connect(function()
	widget.Enabled=not widget.Enabled
end)

local function baseUrl()
	return BACKEND_BASE_URL:gsub("/+$","")
end

local function parts(v)
	local t={}
	for n in tostring(v):gmatch("%d+") do table.insert(t,tonumber(n)) end
	return t
end

local function newer(required,current)
	local a,b=parts(required),parts(current)
	for i=1,math.max(#a,#b) do
		local x,y=a[i] or 0,b[i] or 0
		if x~=y then return x>y end
	end
	return false
end

local function sanitize(name)
	return tostring(name or "Untitled")
		:gsub('[%c/\\:*?"<>|]',"_")
		:sub(1,60)
end

local function cf(a)
	if type(a)=="table" and #a>=12 then
		return CFrame.new(table.unpack(a,1,12))
	end
	return CFrame.identity
end

local function color(value)
	if type(value)=="table" and value.__type=="Color3" then
		return Color3.new(
			tonumber(value.r) or 0,
			tonumber(value.g) or 0,
			tonumber(value.b) or 0
		)
	end
	return value
end

local function redeem(code)
	local response=HttpService:RequestAsync({
		Url=baseUrl().."/api/impact-animator/export/"..HttpService:UrlEncode(code),
		Method="GET",
	})

	if not response.Success then
		error("HTTP "..tostring(response.StatusCode).." while retrieving code.")
	end

	local decoded=HttpService:JSONDecode(response.Body)

	if not decoded.ok or type(decoded.export)~="table" then
		error(decoded.error or "Invalid relay response.")
	end

	return decoded.export
end

local DESC_PROPS={
	"Shirt","Pants","GraphicTShirt",
	"Face","Head","Torso","LeftArm","RightArm","LeftLeg","RightLeg",
	"BackAccessory","FaceAccessory","FrontAccessory","HairAccessory",
	"HatAccessory","NeckAccessory","ShouldersAccessory","WaistAccessory",
	"JacketAccessory","SweaterAccessory","ShortsAccessory",
	"LeftShoeAccessory","RightShoeAccessory","DressSkirtAccessory",
	"TShirtAccessory","ShirtAccessory","PantsAccessory",
	"BodyTypeScale","DepthScale","HeadScale","HeightScale",
	"ProportionScale","WidthScale",
	"HeadColor","TorsoColor","LeftArmColor","RightArmColor",
	"LeftLegColor","RightLegColor",
}

local function description(data)
	local d=Instance.new("HumanoidDescription")
	for _,p in ipairs(DESC_PROPS) do
		if data and data[p]~=nil then
			local v=color(data[p])
			pcall(function() d[p]=v end)
		end
	end
	return d
end

local function createRig(info)
	local rigType=info.RigType=="R6"
		and Enum.HumanoidRigType.R6
		or Enum.HumanoidRigType.R15

	local rig

	if type(info.HumanoidDescription)=="table" then
		local d=description(info.HumanoidDescription)
		local ok,result=pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,d,rigType
		)
		d:Destroy()
		if ok then rig=result end
	end

	if not rig and tonumber(info.SourceUserId) then
		local ok,d=pcall(
			Players.GetHumanoidDescriptionFromUserId,
			Players,tonumber(info.SourceUserId)
		)

		if ok and d then
			local ok2,result=pcall(
				Players.CreateHumanoidModelFromDescription,
				Players,d,rigType
			)
			if ok2 then rig=result end
		end
	end

	if not rig then
		local d=Instance.new("HumanoidDescription")
		local ok,result=pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,d,rigType
		)
		d:Destroy()
		if ok then rig=result end
	end

	if not rig then return nil end

	rig.Name=sanitize(info.DisplayName or info.Name or "Rig")
	rig:PivotTo(cf(info.Pivot))
	return rig
end

local function poseFromData(data)
	local pose=Instance.new("Pose")
	pose.Name=tostring(data.name or "Pose")
	pose.CFrame=cf(data.cframe)
	pose.Weight=tonumber(data.weight) or 1

	for _,childData in ipairs(data.children or {}) do
		poseFromData(childData).Parent=pose
	end

	return pose
end

local function sequenceFromData(data,fallbackName)
	if type(data)~="table" then return nil,0 end
	if type(data.keyframes)~="table" or #data.keyframes==0 then return nil,0 end

	local sequence=Instance.new("KeyframeSequence")
	sequence.Name=sanitize(data.name or fallbackName or "Animation")
	sequence.Loop=data.looped==true

	local count=0

	for _,frameData in ipairs(data.keyframes) do
		local keyframe=Instance.new("Keyframe")
		keyframe.Time=tonumber(frameData.time) or 0
		keyframe.Name=tostring(frameData.name or ("Frame_%.3f"):format(keyframe.Time))

		local poseCount=0

		for _,poseData in ipairs(frameData.poses or {}) do
			poseFromData(poseData).Parent=keyframe
			poseCount+=1
		end

		if poseCount>0 then
			keyframe.Parent=sequence
			count+=1
		else
			keyframe:Destroy()
		end
	end

	if count==0 then
		sequence:Destroy()
		return nil,0
	end

	return sequence,count
end

local function findSequenceData(payload,rigInfo)
	local all=payload.keyframeSequences
	if type(all)~="table" then return nil end

	return all[rigInfo.Name]
		or all[rigInfo.DisplayName]
end

local function importPayload(payload)
	if payload.schema~="ImpactAnimatorExport" then
		error("Not an Impact Animator export.")
	end

	if newer(payload.requiredPluginVersion or "0.0.0",PLUGIN_VERSION) then
		error(
			"PLUGIN UPDATE REQUIRED\nExport requires v"
			..tostring(payload.requiredPluginVersion)
			.."\nInstalled: v"..PLUGIN_VERSION
		)
	end

	if type(payload.keyframeSequences)~="table" then
		error(
			"THIS EXPORT DOES NOT CONTAIN REAL KEYFRAMESEQUENCE DATA.\n\n"
			.."Generate a BRAND-NEW code after installing the V5.0 game patch."
		)
	end

	ChangeHistoryService:SetWaypoint("Before Impact Animator Import")

	local project=Instance.new("Folder")
	project.Name=sanitize(payload.projectName or "Impact Animation")
	project.Parent=workspace

	local rigsFolder=Instance.new("Folder")
	rigsFolder.Name="Rigs"
	rigsFolder.Parent=project

	local saves=Instance.new("Folder")
	saves.Name="#animsaves"
	saves.Parent=project

	local rigCount,animationCount,keyframeCount=0,0,0

	for _,rigInfo in ipairs(payload.rigs or {}) do
		local rig=createRig(rigInfo)

		if rig then
			rig.Parent=rigsFolder
			rig:PivotTo(cf(rigInfo.Pivot))
			rigCount+=1

			local data=findSequenceData(payload,rigInfo)
			local sequence,count=sequenceFromData(
				data,
				(payload.projectName or "Animation").."_"..rig.Name
			)

			if sequence then
				sequence.Parent=saves
				animationCount+=1
				keyframeCount+=count
			end
		end
	end

	Selection:Set({project})
	ChangeHistoryService:SetWaypoint("Impact Animator Import")

	return {
		folder=project,
		rigs=rigCount,
		animations=animationCount,
		keyframes=keyframeCount,
	}
end

importButton.MouseButton1Click:Connect(function()
	local code=codeBox.Text:upper():gsub("%s","")

	if not code:match("^IMP[A-Z0-9]+$") then
		status.Text="INVALID CODE\nImpact Animator codes begin with IMP."
		status.TextColor3=RED2
		return
	end

	importButton.Active=false
	importButton.Text="IMPORTING..."
	status.Text="Retrieving real KeyframeSequence export..."
	status.TextColor3=RED

	local ok,payload=pcall(redeem,code)

	if not ok then
		status.Text="IMPORT FAILED\n\n"..tostring(payload)
		status.TextColor3=RED2
		importButton.Text="IMPORT"
		importButton.Active=true
		return
	end

	local ok2,result=pcall(importPayload,payload)

	if not ok2 then
		status.Text="IMPORT ERROR\n\n"..tostring(result)
		status.TextColor3=RED2
		importButton.Text="IMPORT"
		importButton.Active=true
		return
	end

	if result.animations==0 then
		status.Text=
			"AVATAR IMPORTED, BUT ZERO REAL KEYFRAMES WERE FOUND.\n\n"
			.."Check the game Output for 'REAL KEYFRAME ->' before exporting."
		status.TextColor3=RED2
	else
		status.Text=
			"IMPORT COMPLETE\n\n"
			..result.rigs.." rig(s)\n"
			..result.animations.." KeyframeSequence(s)\n"
			..result.keyframes.." REAL Keyframe(s)\n\n"
			.."Workspace > "..result.folder.Name.." > #animsaves"
		status.TextColor3=RED
	end

	importButton.Text="IMPORT"
	importButton.Active=true
end)
